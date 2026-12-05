#!/usr/bin/env bash
# Gate G2, step 1 of 2: replace the history of this repository on GitHub with one commit holding the
# scanned tree. Making the repository public (step 2, Terraform) then exposes no research notes, drafts
# or secrets from earlier commits. Agents cannot run this script (.claude/hooks/guard.sh).
# It also deletes every branch except main, every tag, and the Actions runs of earlier commits, because
# their pages name the old commit SHAs.
# Usage: bash publish/push.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$root/.work/publish"
tree="$work/tree"
repo="$work/repo"
name="$(jq -r '.repo' "$root/publish/config.json")"

tree_hash() { (cd "$tree" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256) | shasum -a 256 | cut -d' ' -f1; }
if [ ! -f "$work/scan.ok" ] || [ "$(cat "$work/scan.ok")" != "$(tree_hash)" ]; then
  echo "The exported tree is not the one that passed the scan. Run export.sh and scan.sh again." >&2
  exit 1
fi

# GitHub keeps refs/pull/* forever, and they would keep the old commits reachable after the switch.
prs="$(gh pr list -R "$name" --state all --json number --jq length)"
if [ "$prs" != 0 ]; then
  echo "$name has $prs pull requests; their refs keep the old history readable. Decide with the operator before publishing." >&2
  exit 1
fi
visibility="$(gh api "repos/$name" --jq .visibility)"
if [ "$visibility" != private ]; then
  echo "warn: $name is already $visibility; anything pushed before now may already have been read."
fi

rm -rf "$repo"
jj git init "$repo"
jj -R "$repo" git remote add origin "https://github.com/$name.git"
jj -R "$repo" git fetch --remote origin --branch main
jj -R "$repo" bookmark track main --remote origin
old="$(jj -R "$repo" --ignore-working-copy log --no-graph -r 'main@origin' -T 'commit_id')"
# Development keeps shipping during the submission work; a ship after the export would be dropped silently.
if [ "$old" != "$(cat "$work/source-commit.txt")" ]; then
  echo "main on GitHub is $old, not the scanned $(cat "$work/source-commit.txt"). Something shipped after the export: run export.sh and scan.sh again." >&2
  exit 1
fi

rsync -a --delete --exclude .jj --exclude .git "$tree/" "$repo/"
# A global gitignore may hide paths such as .claude/; every exported file must be tracked anyway.
(cd "$repo" && xargs jj file track --include-ignored <"$work/files.txt")
jj -R "$repo" status
echo
echo "Target: https://github.com/$name (main, now $old)"
echo "Source commit: $(cat "$work/source-commit.txt")"
echo "This replaces the whole history of main with one commit, deletes the other branches and tags,"
echo "and deletes the Actions runs of earlier commits. It cannot be undone from GitHub."
read -r -p "Replace the history now? [y/N] " answer
[ "$answer" = y ] || { echo "nothing changed"; exit 1; }

jj -R "$repo" commit -m "Submission snapshot"
jj -R "$repo" bookmark set main -r @- --allow-backwards
jj -R "$repo" git push --remote origin -b main
new="$(jj -R "$repo" --ignore-working-copy log --no-graph -r @- -T 'commit_id')"
echo "$new" >"$work/pushed.txt"

failed=0
while IFS= read -r b; do
  [ "$b" = main ] && continue
  gh api -X DELETE "repos/$name/git/refs/heads/$b" >/dev/null || { echo "FAIL could not delete branch $b"; failed=1; }
done < <(gh api "repos/$name/branches" --paginate --jq '.[].name')
while IFS= read -r t; do
  gh api -X DELETE "repos/$name/git/refs/tags/$t" >/dev/null || { echo "FAIL could not delete tag $t"; failed=1; }
done < <(gh api "repos/$name/tags" --paginate --jq '.[].name')
while IFS= read -r id; do
  # A run still in progress cannot be deleted; check-public.sh lists what remains.
  gh api -X DELETE "repos/$name/actions/runs/$id" >/dev/null || { echo "FAIL could not delete Actions run $id"; failed=1; }
done < <(gh api "repos/$name/actions/runs?per_page=100" --paginate --jq ".workflow_runs[] | select(.head_sha != \"$new\") | .id")

bash "$root/factory/event.sh" publish pushed "$name $new" || true
echo "main of $name is now the single commit $new"
if [ "$failed" = 1 ]; then echo "Some deletions failed (above). Fix them before step 2." >&2; exit 1; fi
echo "Step 2: change visibility of github_repository.c0mpiled15 to public in private-terraform and apply."
