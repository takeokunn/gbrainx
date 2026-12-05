#!/usr/bin/env bash
# One command from a local change to the dev URL. Works in the main checkout and in jj workspaces.
#   1. commit the given paths (optional), rebase onto origin/main
#   2. refuse the push if gitleaks finds a secret in the diff
#   3. typecheck, lint, test and build app/ when app/ changed
#   4. list the commits to push and refuse WIP or "do not push" ones (SHIP=0 stops here)
#   5. push main; GitHub Actions builds again and deploys the dev Worker
#   6. wait for that run and smoke-test the dev URL (SHIP_WAIT=0 skips)
# Usage: bash factory/ship.sh                       ship @- (already committed)
#        bash factory/ship.sh -m "<msg>" <paths>    commit the paths from @, then ship
set -euo pipefail
here="$(jj root)"
cd "$here"
event() { bash "$here/factory/event.sh" ship "$1" "$2" >/dev/null 2>&1 || true; }
fail() { echo "ship: $1" >&2; event fail "$1"; exit 1; }

if [ "${1:-}" = -m ]; then
  [ $# -ge 3 ] || fail "usage: bash factory/ship.sh -m <msg> <paths>"
  msg="$2"; shift 2
  jj --quiet commit --no-pager -m "$msg" "$@"
fi

rebase_onto_main() {
  jj --quiet git fetch --remote origin --branch main
  # After publish/push.sh replaced the history, rebasing an old workspace would push every old commit
  # (research notes included) on top of the snapshot.
  if [ "$(jj log --no-pager --no-graph -r 'fork_point(@ | main@origin)' -T 'commit_id')" = "$(jj log --no-pager --no-graph -r 'root()' -T 'commit_id')" ]; then
    fail "origin/main shares no history with this workspace (the history was replaced for publication). Make a new workspace from main@origin and redo the change there."
  fi
  jj --quiet rebase --no-pager -b @ -o main@origin
  if [ -n "$(jj log --no-pager --no-graph -r 'conflicts() & (main@origin..@)' -T 'change_id.short() ++ "\n"')" ]; then
    fail "rebase onto origin/main conflicts; another change touched the same lines. Rebuild this change on top of main."
  fi
}
rebase_onto_main
if [ -z "$(jj log --no-pager --no-graph -r 'main@origin..@-' -T 'commit_id')" ]; then
  echo "ship: nothing to ship; @- is already on origin/main"
  exit 0
fi

if ! command -v gitleaks >/dev/null; then fail "gitleaks is not installed; refusing to push unscanned changes"; fi
if ! jj diff --no-pager --git --from main@origin --to @- | gitleaks stdin --no-banner --redact >/dev/null 2>&1; then
  fail "gitleaks found a secret in the diff. Remove it from the commit (the value stays out of history only if it was never pushed)."
fi

# Personal data and private names are never committed: after the repository goes public, GitHub may still serve
# replaced commits to anyone who has their SHA.
patterns="$(mktemp)"; added="$(mktemp)"
grep -hvE '^[[:space:]]*(#|$)' publish/denylist.example >"$patterns"
if [ -f publish/denylist.local ]; then grep -hvE '^[[:space:]]*(#|$)' publish/denylist.local >>"$patterns"; fi
jj diff --no-pager --git --from main@origin --to @- '~publish/denylist.example' >"$added" || fail "could not read the diff for the denylist check"
hits="$(grep -E '^\+[^+]' "$added" | grep -cIE -f "$patterns" || true)"
rm -f "$patterns" "$added"
if [ "$hits" != 0 ]; then
  fail "$hits added lines match publish/denylist (personal data or private names). Remove them; committed text may stay readable after the repository goes public."
fi

if [ -n "$(jj diff --no-pager --name-only --from main@origin --to @- 'app')" ]; then
  # The ci job of .github/workflows/deploy.yml runs the same four; a commit that fails one is never deployed.
  [ -d app/node_modules ] || (cd app && pnpm install --frozen-lockfile >/dev/null)
  (cd app && pnpm run typecheck >/dev/null && pnpm run lint >/dev/null && pnpm run test >/dev/null &&
    CLOUDFLARE_ENV=dev pnpm run build >/dev/null) ||
    fail "typecheck, lint, test or build failed; nothing was pushed. Run them in app/ to see the error."
  app_changed=1
else
  app_changed=0
fi

echo "ship: commits to push (main@origin..@-):"
jj log --no-pager --no-graph -r 'main@origin..@-' -T '"  " ++ commit_id.short() ++ " " ++ description.first_line() ++ "\n"'
# A local test commit once reached main; such commits are marked in their description and never pushed.
if jj log --no-pager --no-graph -r 'main@origin..@-' -T 'description ++ "\n"' | grep -qiE '(^|[^[:alnum:]])wip([^[:alnum:]]|$)|do not push'; then
  fail "a commit above is marked WIP or 'do not push'; drop it or reword it before shipping"
fi
if [ "${SHIP:-1}" = 0 ]; then
  echo "ship: SHIP=0, checks passed; nothing was pushed"
  exit 0
fi

jj --quiet bookmark set main -r @- --allow-backwards
if ! jj git push --remote origin -b main >/dev/null 2>&1; then
  # Someone pushed in between: rebase once more and retry.
  rebase_onto_main
  jj --quiet bookmark set main -r @- --allow-backwards
  jj git push --remote origin -b main >/dev/null 2>&1 || fail "push rejected twice; run ship.sh again"
fi
sha="$(jj log --no-pager --no-graph -r @- -T 'commit_id')"
event ok "$sha"
echo "ship: pushed $sha to main"

if [ "$app_changed" = 0 ] || [ "${SHIP_WAIT:-1}" = 0 ]; then exit 0; fi
repo="$(jq -r '.repo' publish/config.json)"
run_id=""
for _ in $(seq 1 30); do
  run_id="$(gh run list -R "$repo" --workflow deploy.yml --commit "$sha" --json databaseId -q '.[0].databaseId' 2>/dev/null || true)"
  [ -n "$run_id" ] && break
  sleep 2
done
[ -n "$run_id" ] || fail "no 'CI and Deploy' run appeared for $sha; check the Actions tab"
gh run watch -R "$repo" "$run_id" >/dev/null 2>&1 || true
conclusion="$(gh run view -R "$repo" "$run_id" --json conclusion -q .conclusion)"
case "$conclusion" in
  success) ;;
  # The deploy concurrency group drops a queued run when a newer push arrives; that newer run deploys this commit too.
  cancelled)
    echo "ship: run $run_id was cancelled by a newer run in the deploy queue; that run deploys this commit"
    exit 0
    ;;
  *) fail "CI and Deploy run $run_id ended with '$conclusion'; the previous version is still live. See: gh run view -R $repo $run_id --log-failed" ;;
esac
# The deploy is a step of the ci job, so the run succeeds even when the step is skipped.
step="$(gh run view -R "$repo" "$run_id" --json jobs -q '[.jobs[].steps[] | select(.name == "Deploy Worker") | .conclusion] | first // "missing"')"
[ "$step" = success ] || fail "CI passed but the Deploy Worker step is '$step' (skipped means the CLOUDFLARE_ENV variable is unset); nothing was deployed"
url="$(jq -r '.deploy.dev_url' factory/profile.json)"
if [ "$url" = unset ]; then
  echo "ship: deployed; set deploy.dev_url in factory/profile.json to enable the smoke test"
  exit 0
fi
bash publish/smoke.sh "$url" || fail "smoke test failed on $url (reason above). If the app is broken, restore the previous version: bash factory/rollback.sh dev"
event deployed "$sha"
echo "ship: $url is serving $sha"
