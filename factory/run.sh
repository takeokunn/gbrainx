#!/usr/bin/env bash
# Minimal software factory loop: spec -> human approval -> plan -> build -> verify (hidden scenarios) -> review -> deploy.
# A human runs it in a terminal; agents are blocked from starting it (.claude/hooks/guard.sh, gate G2).
# Each stage is a headless Claude Code run; every stage appends one JSON line to factory/log.jsonl
# so the demo can show the factory working without anyone typing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/app"
SPEC="$ROOT/spec/SPEC.md"
SCENARIOS="$ROOT/scenarios"   # kept outside app/ so the builder does not see them
LOG="$ROOT/factory/log.jsonl"
MAX_ROUNDS="${MAX_ROUNDS:-3}"
BUDGET_USD="${BUDGET_USD:-2}"  # per stage

[ -d "$APP" ] || { echo "app/ is missing; the app session creates it" >&2; exit 1; }

log() { # stage status detail
  printf '{"ts":"%s","stage":"%s","status":"%s","detail":%s}\n' \
    "$(date -u +%FT%TZ)" "$1" "$2" "$(printf '%s' "$3" | jq -Rs .)" >>"$LOG"
  printf '[%s] %-8s %s\n' "$(date +%T)" "$1" "$2"
}

agent() { # mode prompt
  # Runs from the repo root so .claude/settings.json and .claude/hooks apply. FACTORY_ROLE=builder makes
  # .claude/hooks/guard.sh confine edits to app/ and block push and deploy.
  (cd "$ROOT" && FACTORY_ROLE=builder claude -p "$2" --permission-mode "$1" \
    --max-budget-usd "$BUDGET_USD" --output-format json) | jq -r '.result'
}

# The only human decision in the loop: approve the spec change before any code is generated.
# APPROVE=0 skips the prompt for unattended rehearsal runs.
approve_spec() {
  if [ -d "$ROOT/.jj" ]; then
    (cd "$ROOT" && jj diff --no-pager --git spec/SPEC.md)
  else
    cat "$SPEC"
  fi
  read -r -p "Approve this spec for the factory run? [y/N] " answer
  [ "$answer" = y ]
}

log spec start "$(head -c 400 "$SPEC")"
if [ "${APPROVE:-1}" = 1 ]; then
  if ! approve_spec; then
    log spec rejected "human did not approve the spec"
    exit 1
  fi
  log spec approved "human approved the spec"
fi
plan="$(agent plan "Read this spec and write a short implementation plan with a test list. Spec:
$(cat "$SPEC")")"
printf '%s\n' "$plan" >"$ROOT/factory/PLAN.md"
log plan ok "$plan"

feedback=""
for round in $(seq 1 "$MAX_ROUNDS"); do
  agent acceptEdits "Implement the spec in app/ (edit nothing outside app/). Write unit tests and make \`npm --prefix app test\` pass (use \`npm --prefix app install\` for dependencies).
Spec:
$(cat "$SPEC")
Plan:
$plan
${feedback:+Failures from the hidden acceptance scenarios (fix the cause, not the scenario):
$feedback}" >/dev/null
  log build "round-$round" "build finished"

  if out="$("$ROOT/factory/verify.sh" "$APP" "$SCENARIOS" 2>&1)"; then
    log verify pass "$out"
    break
  fi
  feedback="$out"
  log verify fail "$out"
  if [ "$round" -eq "$MAX_ROUNDS" ]; then
    log factory stopped "acceptance scenarios still failing after $MAX_ROUNDS rounds"
    exit 1
  fi
done

review="$(agent plan "Review app/ for security issues and spec violations. List findings by severity; say NONE if there are none.")"
log review ok "$review"

# Gate G5: the second human y. The command comes from app/DEPLOY.md via factory/profile.json; once
# production deploys come from the public submission repo, the private repo stops deploying.
deploy_cmd="$(jq -r '.deploy.command' "$ROOT/factory/profile.json")"
source_repo="$(jq -r '.submission.deploy_source // "unset"' "$ROOT/publish/config.json" 2>/dev/null || echo unset)"
if [ "$source_repo" = public ]; then
  log deploy skipped "production deploys come from the public submission repo"
elif [ "$deploy_cmd" = unset ]; then
  log deploy skipped "deploy.command in factory/profile.json is unset (see app/DEPLOY.md)"
else
  read -r -p "Deploy with '$deploy_cmd'? [y/N] " answer
  if [ "$answer" = y ]; then
    if out="$(cd "$ROOT" && bash -c "$deploy_cmd" 2>&1)"; then
      log deploy ok "$(printf '%s\n' "$out" | tail -n 5)"
    else
      log deploy fail "$(printf '%s\n' "$out" | tail -n 5)"
      exit 1
    fi
  else
    log deploy rejected "human did not approve the deploy"
  fi
fi
