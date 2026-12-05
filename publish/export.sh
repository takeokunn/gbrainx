#!/usr/bin/env bash
# Export the files publish/manifest.txt allows from one jj revision into .work/publish/tree.
# Reads committed content only (jj file show), so untracked and ignored files never leave.
# Usage: bash publish/export.sh [<revision>]   (default: fetch, then main@origin, the commit push.sh replaces)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"  # jj prints paths relative to the current directory
if [ $# = 0 ]; then jj git fetch --remote origin --branch main; fi
rev="${1:-main@origin}"
manifest="$root/publish/manifest.txt"
work="$root/.work/publish"
tree="$work/tree"

commit="$(jj --ignore-working-copy log --no-graph -r "exactly($rev, 1)" -T 'commit_id')"
rm -rf "$tree" "$work/scan.ok"
mkdir -p "$tree"

includes=(); excludes=(); maps=()
while read -r kind a b; do
  case "$kind" in
    include) includes+=("$a") ;;
    exclude) excludes+=("$a") ;;
    map) maps+=("$a=$b") ;;
    '' | '#'*) ;;
    *) echo "unknown manifest line: $kind $a $b" >&2; exit 2 ;;
  esac
done <"$manifest"

copy() { # src dest
  mkdir -p "$(dirname "$tree/$2")"
  jj --ignore-working-copy file show -r "$commit" "root:\"$1\"" >"$tree/$2"
  case "$2" in *.sh) chmod +x "$tree/$2" ;; esac
  echo "$2" >>"$work/files.txt"
}

: >"$work/files.txt"
while IFS= read -r path; do
  keep=0
  for p in "${includes[@]}"; do case "$path" in "$p"*) keep=1 ;; esac; done
  for p in "${excludes[@]}"; do
    # shellcheck disable=SC2254 # the manifest pattern is meant to glob
    case "$path" in $p) keep=0 ;; esac
  done
  if [ "$keep" = 1 ]; then copy "$path" "$path"; fi
done < <(jj --ignore-working-copy file list -r "$commit")

for m in "${maps[@]}"; do copy "${m%%=*}" "${m#*=}"; done

echo "$commit" >"$work/source-commit.txt"
echo "exported $(wc -l <"$work/files.txt" | tr -d ' ') files from $commit to .work/publish/tree"
