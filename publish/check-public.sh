#!/usr/bin/env bash
# Read-only status of the public submission repo: its current name, visibility, main branch,
# secret names (never values), Actions variables and the latest workflow runs. Usage: bash publish/check-public.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
config="$root/publish/config.json"
name="$(jq -r 'if .public_repo_final_name != "unset" then .public_repo_final_name else .public_repo end' "$config")"

if ! info="$(gh api "repos/$name" --jq '"\(.full_name) \(.visibility) default=\(.default_branch)"' 2>&1)"; then
  echo "FAIL cannot read repos/$name: $info"
  exit 1
fi
echo "repo     $info"
actual="${info%% *}"
if [ "$actual" != "$name" ]; then echo "warn     repo answers as $actual; set public_repo_final_name in publish/config.json"; fi

if sha="$(gh api "repos/$actual/branches/main" --jq '.commit.sha' 2>/dev/null)"; then
  echo "main     $sha"
else
  echo "main     none (nothing published yet)"
fi
echo "secrets  $(gh secret list --repo "$actual" --json name --jq '[.[].name] | join(", ")' 2>&1)"
echo "vars     $(gh variable list --repo "$actual" --json name,value --jq 'map("\(.name)=\(.value)") | join(", ")' 2>&1)"
echo "runs"
gh api "repos/$actual/actions/runs?per_page=3" --jq '.workflow_runs[] | "         \(.name) \(.status) \(.conclusion // "-") \(.head_sha[0:7]) \(.html_url)"' 2>&1
