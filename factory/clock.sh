#!/usr/bin/env bash
# Times from factory/profile.json. They are guides: nothing stops work when one passes. submit_start is the
# latest time to start the submission work (.claude/skills/publish-submission/SKILL.md).
# Usage: bash factory/clock.sh   print the current time, the next time, and the minutes left to submit_start
# FACTORY_NOW=HH:MM overrides the clock for tests.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
profile="$root/factory/profile.json"
now="${FACTORY_NOW:-$(date +%H:%M)}"
to_min() { echo $((10#${1%%:*} * 60 + 10#${1##*:})); }

next="$(jq -r '.times | to_entries | sort_by(.value)[] | "\(.key) \(.value)"' "$profile" |
  while read -r name t; do
    if [ "$(to_min "$t")" -gt "$(to_min "$now")" ]; then
      echo "$name $t"
      break
    fi
  done)"
if [ -z "$next" ]; then
  echo "now $now; every time has passed"
else
  read -r name t <<<"$next"
  echo "now $now; next $name at $t ($(($(to_min "$t") - $(to_min "$now"))) min left)"
fi
start="$(jq -r '.times.submit_start' "$profile")"
left=$(($(to_min "$start") - $(to_min "$now")))
if [ "$left" -ge 0 ]; then
  echo "start the submission work by $start ($left min left)"
else
  echo "the submission work should have started at $start ($((-left)) min ago)"
fi
