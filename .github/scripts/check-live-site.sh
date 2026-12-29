#!/usr/bin/env bash
# Checks that a deployed GraphHopper site works: it is awake, runs the expected commit, shows the map page
# and returns a car, a bike and a foot route in Monaco.
set -u

if [ $# -lt 1 ]; then
  echo "Usage: check-live-site.sh <site-url> [expected-commit]" >&2
  echo "Optional settings: TIMEOUT_SECONDS (default 900), POLL_SECONDS (default 10)" >&2
  exit 2
fi

SITE="${1%/}"
EXPECTED="${2:-}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-900}"
POLL_SECONDS="${POLL_SECONDS:-10}"
ROUTE="point=43.7305,7.4165&point=43.7400,7.4300"
DEADLINE=$((SECONDS + TIMEOUT_SECONDS))

fail() { echo "FAILED: $1" >&2; exit 1; }
get() { curl --silent --fail --max-time 60 "$SITE$1"; }

# A free host needs time to wake up, so keep trying until the deadline.
until get /health > /dev/null; do
  [ $SECONDS -lt $DEADLINE ] || fail "$SITE is not reachable after $TIMEOUT_SECONDS seconds"
  sleep "$POLL_SECONDS"
done
echo "OK: site is awake"

# During a deploy the old version keeps answering until the new one is ready.
if [ -n "$EXPECTED" ]; then
  until FOUND="$(get /maps/version.txt | tr -d '[:space:]')"; [ "$FOUND" = "$EXPECTED" ]; do
    [ $SECONDS -lt $DEADLINE ] || fail "expected $EXPECTED but found ${FOUND:-no version}"
    sleep "$POLL_SECONDS"
  done
  echo "OK: running $EXPECTED"
fi

get /maps/ > /dev/null || fail "the map page did not load"
echo "OK: map page loads"

for PROFILE in car bike foot; do
  # An answer without a path has no distance, so checking the status code alone is not enough.
  get "/route?$ROUTE&profile=$PROFILE" | grep -Eq '"distance":[0-9.]*[1-9]' || fail "no $PROFILE route"
  echo "OK: $PROFILE route"
done

echo "All checks passed for $SITE"
