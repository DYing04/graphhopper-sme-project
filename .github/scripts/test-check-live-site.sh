#!/usr/bin/env bash
# Tests for check-live-site.sh. Each test starts a small fake site, so failures can be created on demand.
# Run: bash .github/scripts/test-check-live-site.sh
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
CHECK="$HERE/check-live-site.sh"
WORK="$(mktemp -d)"
PORT="${TEST_PORT:-18765}"
URL="http://127.0.0.1:$PORT"
NEW=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
OLD=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
PYTHON=python3; "$PYTHON" -c '' 2>/dev/null || PYTHON=python
SITE_PID=""
PASSED=0
FAILED=0

stop_site() {
  [ -n "$SITE_PID" ] && kill "$SITE_PID" 2>/dev/null && wait "$SITE_PID" 2>/dev/null
  SITE_PID=""
}
trap 'stop_site; rm -rf "$WORK"' EXIT

cat > "$WORK/site.py" <<'PY'
import os, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

env = os.environ.get
start = time.time()

class Site(BaseHTTPRequestHandler):
    def reply(self, code, body):
        self.send_response(code)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        url = urlparse(self.path)
        age = time.time() - start
        if age < float(env("ASLEEP_SECONDS", "0")):
            return self.reply(503, "asleep")
        if url.path == "/health":
            return self.reply(200, "OK")
        if url.path == "/maps/version.txt":
            old = age < float(env("OLD_VERSION_SECONDS", "0"))
            return self.reply(200, (env("OLD_VERSION") if old else env("VERSION")) + "\n")
        if url.path == "/maps/":
            return self.reply(404 if env("NO_MAP") else 200, "<html></html>")
        if url.path == "/route":
            query = parse_qs(url.query)
            profile = query.get("profile", [""])[0]
            if profile == env("BROKEN_PROFILE") or len(query.get("point", [])) != 2:
                return self.reply(400, '{"message":"no route"}')
            if env("EMPTY_ROUTE"):
                return self.reply(200, '{"info":{},"paths":[]}')
            return self.reply(200, '{"info":{},"paths":[{"distance":2768.892,"time":220687}]}')
        return self.reply(404, "not found")

    def log_message(self, *args):
        pass

HTTPServer(("127.0.0.1", int(sys.argv[1])), Site).serve_forever()
PY

# start_site [NAME=value ...]: starts the fake site with those settings
start_site() {
  env VERSION="$NEW" OLD_VERSION="$OLD" "$@" "$PYTHON" "$WORK/site.py" "$PORT" &
  SITE_PID=$!
  for _ in $(seq 1 50); do
    curl -s -o /dev/null "$URL/" && return
    sleep 0.1
  done
  echo "fake site did not start"; exit 1
}

# expect NAME EXIT_CODE TEXT [check arguments ...]: runs the check and compares exit code and output
expect() {
  local name="$1" want_code="$2" want_text="$3" output code
  shift 3
  output="$(TIMEOUT_SECONDS="${LIMIT:-10}" POLL_SECONDS=1 bash "$CHECK" "$@" 2>&1)"
  code=$?
  stop_site
  if [ "$code" = "$want_code" ] && grep -qF -- "$want_text" <<< "$output"; then
    PASSED=$((PASSED + 1)); echo "PASS  $name"
  else
    FAILED=$((FAILED + 1)); echo "FAIL  $name (exit $code, wanted $want_code and \"$want_text\")"
    sed 's/^/      /' <<< "$output"
  fi
}

start_site;                              expect "healthy site passes" 0 "All checks passed" "$URL" "$NEW"
start_site ASLEEP_SECONDS=3;             expect "waits for a sleeping site" 0 "All checks passed" "$URL" "$NEW"
LIMIT=3                                  expect "fails when the site never answers" 1 "not reachable" "$URL" "$NEW"
start_site VERSION="$OLD"; LIMIT=3       expect "fails on the wrong version" 1 "expected $NEW but found $OLD" "$URL" "$NEW"
start_site OLD_VERSION_SECONDS=3;        expect "waits for the new version" 0 "All checks passed" "$URL" "$NEW"
start_site NO_MAP=1;                     expect "fails when the map page is missing" 1 "map page did not load" "$URL" "$NEW"
start_site BROKEN_PROFILE=car;           expect "fails when the car route fails" 1 "no car route" "$URL" "$NEW"
start_site BROKEN_PROFILE=bike;          expect "fails when the bike route fails" 1 "no bike route" "$URL" "$NEW"
start_site BROKEN_PROFILE=foot;          expect "fails when the foot route fails" 1 "no foot route" "$URL" "$NEW"
start_site EMPTY_ROUTE=1;                expect "fails when the reply has no route" 1 "no car route" "$URL" "$NEW"
start_site VERSION="$OLD";               expect "skips the version check when none is given" 0 "All checks passed" "$URL"
                                         expect "shows usage without a web address" 2 "Usage:"
start_site;                              expect "accepts a trailing slash" 0 "All checks passed" "$URL/" "$NEW"

echo "$PASSED passed, $FAILED failed"
[ "$FAILED" = 0 ]
