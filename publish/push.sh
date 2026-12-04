#!/usr/bin/env bash
# Gate G6: a human publishes the scanned snapshot to the public submission repo. Agents cannot run
# this script (.claude/hooks/guard.sh). Each run adds one snapshot commit on top of the public main,
# so private history, research notes and drafts never reach the public repo.
# Usage: bash publish/push.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$root/.work/publish"
tree="$work/tree"
repo="$work/repo"
config="$root/publish/config.json"
name="$(jq -r 'if .public_repo_final_name != "unset" then .public_repo_final_name else .public_repo end' "$config")"

tree_hash() { (cd "$tree" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256) | shasum -a 256 | cut -d' ' -f1; }
if [ ! -f "$work/scan.ok" ] || [ "$(cat "$work/scan.ok")" != "$(tree_hash)" ]; then
  echo "The exported tree is not the one that passed the scan. Run export.sh and scan.sh again." >&2
  exit 1
fi

if [ ! -d "$repo/.jj" ]; then
  jj git init "$repo"
  jj -R "$repo" git remote add origin "https://github.com/$name.git"
fi
jj -R "$repo" git fetch --remote origin --branch main || true
first=1
if jj -R "$repo" --ignore-working-copy log --no-graph -r 'main@origin' -T 'commit_id' >/dev/null 2>&1; then
  first=0
  jj -R "$repo" new main@origin
fi

rsync -a --delete --exclude .jj --exclude .git "$tree/" "$repo/"
# A global gitignore may hide paths such as .claude/; every exported file must be tracked anyway.
(cd "$repo" && xargs jj file track --include-ignored <"$work/files.txt")
jj -R "$repo" status
echo
echo "Target: https://github.com/$name (main)"
echo "Source commit in the private repo: $(cat "$work/source-commit.txt")"
read -r -p "Publish this snapshot to the public repo? [y/N] " answer
[ "$answer" = y ] || { echo "not published"; exit 1; }

msg="Submission snapshot"
[ "$first" = 1 ] || msg="Update submission snapshot"
jj -R "$repo" commit -m "$msg"
if [ "$first" = 1 ]; then
  jj -R "$repo" git push --remote origin --named main=@-
else
  jj -R "$repo" bookmark set main -r @-
  jj -R "$repo" git push --remote origin -b main
fi
pushed="$(jj -R "$repo" --ignore-working-copy log --no-graph -r @- -T 'commit_id')"
bash "$root/factory/event.sh" publish pushed "$name $pushed"
echo "published $pushed to https://github.com/$name"
