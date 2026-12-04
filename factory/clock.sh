#!/usr/bin/env bash
# Time gates from factory/profile.json.
# Usage: bash factory/clock.sh               print the current time and the next gate
#        bash factory/clock.sh --past <gate>  exit 0 if the gate time has passed, 1 if not, 2 on error
# FACTORY_NOW=HH:MM overrides the clock for tests.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
profile="$root/factory/profile.json"
now="${FACTORY_NOW:-$(date +%H:%M)}"
to_min() { echo $((10#${1%%:*} * 60 + 10#${1##*:})); }

if [ "${1:-}" = --past ]; then
  gate="${2:-}"
  t="$(jq -r --arg g "$gate" '.times[$g] // empty' "$profile")" || exit 2
  if [ -z "$t" ]; then
    echo "unknown gate: $gate" >&2
    exit 2
  fi
  if [ "$(to_min "$now")" -ge "$(to_min "$t")" ]; then exit 0; else exit 1; fi
fi

next="$(jq -r '.times | to_entries | sort_by(.value)[] | "\(.key) \(.value)"' "$profile" |
  while read -r gate t; do
    if [ "$(to_min "$t")" -gt "$(to_min "$now")" ]; then
      echo "$gate $t"
      break
    fi
  done)"
if [ -z "$next" ]; then
  echo "now $now; every gate has passed"
else
  read -r gate t <<<"$next"
  echo "now $now; next gate $gate at $t ($(($(to_min "$t") - $(to_min "$now"))) min left)"
fi
