#!/usr/bin/env bash
# Verdict for one candidate: run the unit tests and hidden scenarios against its app directory and compare
# the pass count with the best recorded in factory/state.json. The agent sees the verdict and the failure
# messages, never the scenario files.
# Usage: bash factory/adopt.sh <app-dir> <label>
# Prints one JSON line {verdict, label, passed, total, unit_tests, best_before, failures}.
#   adopt  more scenarios pass than the best; state.json is updated
#   keep   same count as the best and unit tests pass; the lead decides with the verifier's result
#   revert fewer scenarios pass, or unit tests fail
#   error  verify.sh printed no pass count
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
if [ $# -ne 2 ]; then
  echo "usage: bash factory/adopt.sh <app-dir> <label>" >&2
  exit 2
fi
app="$1"
label="$2"
state="$root/factory/state.json"

out="$(bash "$root/factory/verify.sh" "$app" "$root/scenarios" 2>&1)"
line="$(printf '%s\n' "$out" | grep -E '^scenarios: [0-9]+/[0-9]+ passed$' | tail -1)"
unit=pass
if printf '%s\n' "$out" | grep -q '^unit tests failed'; then unit=fail; fi
best="$(jq -r '.best_pass // -1' "$state")"
passed=-1
total=-1
if [ -n "$line" ]; then
  counts="${line#scenarios: }"
  counts="${counts% passed}"
  passed="${counts%/*}"
  total="${counts#*/}"
fi

if [ -z "$line" ]; then
  verdict=error
elif [ "$unit" = fail ] || [ "$passed" -lt "$best" ]; then
  verdict=revert
elif [ "$passed" -gt "$best" ]; then
  verdict=adopt
else
  verdict=keep
fi

if [ "$verdict" = adopt ]; then
  tmp="$(mktemp)"
  jq --argjson p "$passed" --argjson t "$total" --arg l "$label" --arg at "$(date +%H:%M)" \
    '.best_pass = $p | .best_total = $t | .best_label = $l | .adopted_at = $at' "$state" >"$tmp" && mv "$tmp" "$state"
fi

failures="$(printf '%s\n' "$out" | grep -E '^(scenario .* failed:|unit tests failed)' || true)"
bash "$root/factory/event.sh" adopt "$verdict" "$label $passed/$total" || true
jq -cn --arg v "$verdict" --arg l "$label" --argjson p "$passed" --argjson t "$total" --arg u "$unit" \
  --argjson b "$best" --arg f "$failures" \
  '{verdict: $v, label: $l, passed: $p, total: $t, unit_tests: $u, best_before: $b, failures: ($f | split("\n") | map(select(. != "")))}'
