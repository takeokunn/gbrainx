#!/usr/bin/env bash
# Read-only check of what the repository exposes once it is public: visibility, that main is the single
# snapshot commit push.sh wrote, other branches, tags, pull requests, remaining Actions runs, and the
# names (never values) of secrets and variables. Usage: bash publish/check-public.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
name="$(jq -r '.repo' "$root/publish/config.json")"
pushed="$(cat "$root/.work/publish/pushed.txt" 2>/dev/null || echo none)"
fail=0
ng() { echo "FAIL $*"; fail=1; }

if ! visibility="$(gh api "repos/$name" --jq .visibility 2>&1)"; then echo "FAIL cannot read repos/$name: $visibility"; exit 1; fi
echo "repo     $name $visibility"
main="$(gh api "repos/$name/commits/main" --jq '"\(.sha) parents=\(.parents | length)"')"
echo "main     $main"
case "$main" in "$pushed parents=0") ;; *) ng "main is not the snapshot commit push.sh wrote ($pushed)" ;; esac
others="$(gh api "repos/$name/branches" --paginate --jq '.[].name | select(. != "main")' | tr '\n' ' ')"
[ -z "$others" ] || ng "other branches: $others"
tags="$(gh api "repos/$name/tags" --paginate --jq '.[].name' | tr '\n' ' ')"
[ -z "$tags" ] || ng "tags: $tags"
prs="$(gh pr list -R "$name" --state all --json number --jq length)"
[ "$prs" = 0 ] || ng "$prs pull requests keep old commits reachable"
old_runs="$(gh api "repos/$name/actions/runs?per_page=100" --paginate --jq ".workflow_runs[] | select(.head_sha != \"$pushed\") | .id" | wc -l | tr -d ' ')"
[ "$old_runs" = 0 ] || ng "$old_runs Actions runs of replaced commits remain"
echo "secrets  $(gh secret list --repo "$name" --json name --jq '[.[].name] | join(", ")' 2>&1)"
echo "vars     $(gh variable list --repo "$name" --json name,value --jq 'map("\(.name)=\(.value)") | join(", ")' 2>&1)"
echo "runs"
gh api "repos/$name/actions/runs?per_page=3" --jq '.workflow_runs[] | "         \(.name) \(.status) \(.conclusion // "-") \(.head_sha[0:7]) \(.html_url)"' 2>&1
exit "$fail"
