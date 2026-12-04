#!/usr/bin/env bash
# Minimal software factory loop: spec -> human approval -> plan -> build -> verify (hidden scenarios) -> review -> deploy.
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

mkdir -p "$APP"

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
  if git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
    git -C "$ROOT" --no-pager diff -- "$SPEC"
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

if [ -x "$ROOT/factory/deploy.sh" ]; then
  url="$("$ROOT/factory/deploy.sh" "$APP")"
  log deploy ok "$url"
fi
