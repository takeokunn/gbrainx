#!/usr/bin/env bash
# Acceptance gate: unit tests, then hidden scenarios the builder agent never saw.
# Each scenarios/*.sh receives the app directory and exits non-zero on failure.
set -uo pipefail
APP="$1"; SCENARIOS="$2"
fail=0

(cd "$APP" && npm test --silent) || { echo "unit tests failed"; fail=1; }

total=0; passed=0
for s in "$SCENARIOS"/*.sh; do
  [ -e "$s" ] || continue
  total=$((total + 1))
  if out="$(bash "$s" "$APP" 2>&1)"; then
    passed=$((passed + 1))
  else
    echo "scenario $(basename "$s") failed: $out"
    fail=1
  fi
done
echo "scenarios: $passed/$total passed"
exit "$fail"
