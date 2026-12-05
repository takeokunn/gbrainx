#!/usr/bin/env bash
# Pre-publish scan of .work/publish/tree and of the repository history. Fails closed: a missing tool or a missing local denylist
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

# The old commits stop being reachable from any ref after push.sh, but GitHub may still serve them by
# SHA, so a secret that was ever committed must be rotated before the repository goes public.
if command -v gitleaks >/dev/null 2>&1 && gitdir="$(cd "$root" && jj git root 2>/dev/null)"; then
  if gitleaks git "$gitdir" --no-banner --redact >"$work/gitleaks-history.txt" 2>&1; then
    ok "gitleaks found no secrets in the history"
  elif [ "${HISTORY_SECRETS_ROTATED:-}" = 1 ]; then
    warn "gitleaks found secrets in the history; HISTORY_SECRETS_ROTATED=1 says they were rotated"
  else
    ng "gitleaks found secrets in the history (see .work/publish/gitleaks-history.txt). Rotate them, then rerun with HISTORY_SECRETS_ROTATED=1"
  fi
else
  ng "cannot scan the history (gitleaks or the git directory is missing)"
fi

patterns="$work/denylist.patterns"
grep -hvE '^[[:space:]]*(#|$)' "$root/publish/denylist.example" >"$patterns"
if [ -f "$local_list" ] && grep -qvE '^[[:space:]]*(#|$)' "$local_list"; then
  grep -hvE '^[[:space:]]*(#|$)' "$local_list" >>"$patterns"
  ok "publish/denylist.local loaded"
else
  ng "publish/denylist.local is missing or empty (copy publish/denylist.example and add the team's names)"
fi
# Print file:line only, so a matched secret or name is not echoed to the terminal. The pattern file itself is
# published and matches its own lines.
hits="$(grep -rnIE --exclude=denylist.example -f "$patterns" "$tree" | cut -d: -f1,2 | sed "s|^$tree/||")"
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
  warn "references to files that the snapshot drops (a human decides at G2):"
  while IFS= read -r l; do echo "     $l"; done <<<"$dangling"
fi

if [ "$fail" = 0 ]; then
  tree_hash >"$work/scan.ok"
  echo "scan passed; tree hash recorded in .work/publish/scan.ok"
fi
exit "$fail"
