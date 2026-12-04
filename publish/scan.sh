#!/usr/bin/env bash
# Pre-publish scan of .work/publish/tree. Fails closed: a missing tool or a missing local denylist
# is a failure, not a skip. On success it records the tree hash that push.sh requires.
# Usage: bash publish/scan.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$root/.work/publish"
tree="$work/tree"
local_list="$root/publish/denylist.local"
fail=0
ok() { echo "ok   $*"; }
ng() {
  echo "FAIL $*"
  fail=1
}
warn() { echo "warn $*"; }

tree_hash() { (cd "$tree" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256) | shasum -a 256 | cut -d' ' -f1; }

rm -f "$work/scan.ok"
if [ ! -s "$work/files.txt" ] || [ ! -d "$tree" ]; then
  echo "FAIL nothing exported; run bash publish/export.sh first"
  exit 1
fi
ok "$(wc -l <"$work/files.txt" | tr -d ' ') exported files"

if command -v gitleaks >/dev/null 2>&1; then
  if gitleaks dir "$tree" --no-banner --redact >"$work/gitleaks.txt" 2>&1; then ok "gitleaks found no secrets"; else ng "gitleaks reported findings (see .work/publish/gitleaks.txt)"; fi
else
  ng "gitleaks not found"
fi

patterns="$work/denylist.patterns"
grep -hvE '^[[:space:]]*(#|$)' "$root/publish/denylist.example" >"$patterns"
if [ -f "$local_list" ] && grep -qvE '^[[:space:]]*(#|$)' "$local_list"; then
  grep -hvE '^[[:space:]]*(#|$)' "$local_list" >>"$patterns"
  ok "publish/denylist.local loaded"
else
  ng "publish/denylist.local is missing or empty (copy publish/denylist.example and add the team's names)"
fi
# Print file:line only, so a matched secret or name is not echoed to the terminal.
hits="$(grep -rnIE -f "$patterns" "$tree" | cut -d: -f1,2 | sed "s|^$tree/||")"
if [ -n "$hits" ]; then
  ng "denylist matches:"
  while IFS= read -r l; do echo "     $l"; done <<<"$hits"
else
  ok "no denylist matches"
fi

readme="$tree/README.md"
if [ -f "$readme" ]; then
  if grep -q 'TODO(' "$readme"; then ng "README.md still has TODO( placeholders"; else ok "README.md has no TODO( placeholders"; fi
  for h in '## Built before the event' '## Built today'; do
    if grep -qF "$h" "$readme"; then ok "README.md has '$h'"; else ng "README.md lacks '$h'"; fi
  done
else
  ng "README.md missing (publish/README.md is mapped to it)"
fi

dangling="$(grep -rnIE 'docs/|hackathon-brief|demo-and-submit|publish-submission|judge\.md|(^|[ `(])/(kickoff|pitch|retro|publish)([^a-z/]|$)' "$tree" --exclude=README.md | cut -d: -f1,2 | sed "s|^$tree/||")"
if [ -n "$dangling" ]; then
  warn "references to files that stay private (a human decides at G6):"
  while IFS= read -r l; do echo "     $l"; done <<<"$dangling"
fi

if [ "$fail" = 0 ]; then
  tree_hash >"$work/scan.ok"
  echo "scan passed; tree hash recorded in .work/publish/scan.ok"
fi
exit "$fail"
