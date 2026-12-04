#!/usr/bin/env bash
# Checks a deployed URL before it goes on the submission form: HTTP status, and no denylist match
# in the returned page. Usage: bash publish/smoke.sh <url>
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
url="${1:?usage: bash publish/smoke.sh <url>}"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
code="$(curl -sS -L --max-time 20 -o "$body" -w '%{http_code}' "$url")" || { echo "FAIL curl could not reach $url"; exit 1; }
fail=0
case "$code" in 2??) echo "ok   HTTP $code from $url ($(wc -c <"$body" | tr -d ' ') bytes)" ;; *) echo "FAIL HTTP $code from $url"; fail=1 ;; esac
patterns="$(mktemp)"
trap 'rm -f "$body" "$patterns"' EXIT
grep -hvE '^[[:space:]]*(#|$)' "$root/publish/denylist.example" >"$patterns"
if [ -f "$root/publish/denylist.local" ]; then
  grep -hvE '^[[:space:]]*(#|$)' "$root/publish/denylist.local" >>"$patterns"
else
  echo "FAIL publish/denylist.local is missing"
  fail=1
fi
count="$(grep -cIE -f "$patterns" "$body")"
if [ "$count" -gt 0 ]; then echo "FAIL $count page lines match the denylist"; fail=1; else echo "ok   page has no denylist matches"; fi
exit "$fail"
