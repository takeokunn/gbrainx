#!/usr/bin/env bash
# Factory loop without human stops: spec -> plan -> build -> verify (hidden scenarios) -> ship.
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

log spec start "$(head -c 400 "$SPEC")"
plan="$(agent plan "Read this spec and write a short implementation plan with a test list. Spec:
$(cat "$SPEC")")"
# Not PLAN.md: on a case-insensitive file system that name overwrites factory/plan.md.
printf '%s\n' "$plan" >"$ROOT/factory/plan-run.md"
log plan ok "$plan"

feedback=""
for round in $(seq 1 "$MAX_ROUNDS"); do
  # Permission prompts stalled the headless builder for over 20 minutes; guard.sh still blocks push, deploy,
  # destructive commands and edits outside app/.
  agent bypassPermissions "Implement the spec in app/ (edit nothing outside app/). Write unit tests and make \`pnpm -C app test\` pass (use \`pnpm -C app install\` for dependencies).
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

# Ship only what passed: commit app/ and spec/, then the same checks and push as a human ship.
if out="$(cd "$ROOT" && bash factory/ship.sh -m "feat: factory run $(date +%H%M)" app spec 2>&1)"; then
  log deploy ok "$(printf '%s\n' "$out" | tail -n 3)"
else
  log deploy fail "$(printf '%s\n' "$out" | tail -n 3)"
  exit 1
fi
