# Runs GraphHopper with the Monaco map, small enough for a free host (0.1 CPU, 512 MB).
#
#   docker build -t graphhopper-monaco .
#   docker run --rm -p 8989:8989 graphhopper-monaco     then open http://localhost:8989/maps/
#
# The source is fetched from GitHub, not copied from this folder. That lets this one file build any version,
# including v0-baseline, which was tagged before this file existed:
#   docker build --build-arg SOURCE_REF=v0-baseline -t graphhopper-before .
#
# Docker remembers the last download, so add --no-cache to pick up new commits on a branch such as master.

FROM maven:3.9-eclipse-temurin-25 AS build

ARG SOURCE_REPO=https://github.com/DYing04/graphhopper-sme-project.git
# Tag, branch or full commit to build. Render sets RENDER_GIT_COMMIT to the commit it is deploying.
ARG SOURCE_REF=
ARG RENDER_GIT_COMMIT=

WORKDIR /src
RUN REF="${SOURCE_REF:-${RENDER_GIT_COMMIT:-master}}" \
 && echo "Building $REF from $SOURCE_REPO" \
 && git init -q . \
 && { git fetch -q --depth 1 "$SOURCE_REPO" "$REF" \
      || { echo "ERROR: cannot fetch '$REF'. Use a tag, a branch or a full commit."; exit 1; }; } \
 && git checkout -q FETCH_HEAD

RUN mvn -B -q -DskipTests -pl web -am package

# Publish the commit at /maps/version.txt, so a deploy can be checked from outside.
WORKDIR /app
RUN cp /src/web/target/graphhopper-web-*.jar app.jar \
 && cp /src/config-example.yml config.yml \
 && cp /src/core/files/monaco.osm.gz monaco.osm.gz \
 && mkdir -p com/graphhopper/maps \
 && git -C /src rev-parse HEAD > com/graphhopper/maps/version.txt \
 && jar --update --file app.jar com/graphhopper/maps/version.txt \
 && rm -r com

# Import the map now, including its elevation data, so the running site needs no downloads.
RUN java -Ddw.graphhopper.datareader.file=monaco.osm.gz -jar app.jar import config.yml && rm -rf logs


FROM eclipse-temurin:25-jre

RUN useradd --system --create-home graphhopper
WORKDIR /app
RUN chown graphhopper /app
COPY --from=build --chown=graphhopper /app/ ./
USER graphhopper

# config-example.yml only listens on localhost, which cannot be reached from outside a container.
ENV JAVA_OPTIONS="-Xmx256m -XX:+UseSerialGC \
-Ddw.graphhopper.datareader.file=monaco.osm.gz \
-Ddw.server.application_connectors[0].bind_host=0.0.0.0"

# Start once and record a Java startup cache. With 0.1 CPU this cuts the start from minutes to seconds.
RUN ["bash", "-c", "\
  java -XX:AOTCacheOutput=app.aot $JAVA_OPTIONS -jar app.jar server config.yml > /tmp/training.log 2>&1 & APP=$!; \
  for i in {1..120}; do (exec 3<>/dev/tcp/127.0.0.1/8989) 2>/dev/null && break; sleep 1; done; \
  for p in car bike foot; do \
    exec 3<>/dev/tcp/127.0.0.1/8989 || break; \
    printf 'GET /route?point=43.7305,7.4165&point=43.7400,7.4300&profile=%s HTTP/1.0\\r\\n\\r\\n' $p >&3; cat <&3 > /dev/null; \
  done; \
  kill $APP; wait $APP; \
  if [ ! -s app.aot ]; then cat /tmp/training.log; echo 'ERROR: no startup cache was created'; exit 1; fi; \
  rm -rf logs /tmp/training.log"]

# Hosts choose the port through PORT.
ENV PORT=8989
EXPOSE 8989
CMD ["sh", "-c", "exec java -XX:AOTCache=app.aot -XX:TieredStopAtLevel=1 $JAVA_OPTIONS -Ddw.server.application_connectors[0].port=$PORT -jar app.jar server config.yml"]
