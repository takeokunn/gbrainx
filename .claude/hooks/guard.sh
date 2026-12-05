#!/usr/bin/env bash
# PreToolUse guard. Exit 2 blocks the tool call and shows stderr to Claude.
# Permission deny rules do not stop shell reads such as `cat scenarios/x`, so the
# hidden-scenario, push, publish and builder-scope rules are enforced here as well.
set -euo pipefail
input="$(cat)"
root="${CLAUDE_PROJECT_DIR:-$PWD}"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
path="$(jq -r '.tool_input.file_path // .tool_input.path // ""' <<<"$input")"
command="$(jq -r '.tool_input.command // ""' <<<"$input")"
pattern="$(jq -r '.tool_input.pattern // ""' <<<"$input")"
cwd="$(jq -r '.cwd // ""' <<<"$input")"
block() { echo "$1" >&2; exit 2; }

case "$command" in
  *factory/verify.sh* | *factory/adopt.sh*) ;;
  *scenarios*) block "scenarios/ is human-only. Add a row to factory/DECISIONS.md instead." ;;
esac
case "$path $pattern" in
  *scenarios*) block "scenarios/ is human-only. Add a row to factory/DECISIONS.md instead." ;;
esac

# Every push to the private repo goes through factory/ship.sh, which scans for secrets and builds first.
case "$command" in
  *"git push"*) block "push with bash factory/ship.sh (secret scan and build run before the push)" ;;
esac

# G2: the public snapshot is pushed by a human typing y in a terminal.
case "$command" in
  *publish/push.sh*) block "publish/push.sh is run by a human (gate G2). Report the scan result and stop." ;;
esac

# G2: agents never write to the public submission repo, under its first or its renamed name.
config="$root/publish/config.json"
if [ -f "$config" ]; then
  while IFS= read -r repo; do
    case "$command" in *"$repo"*) block "the public submission repo is written only through publish/push.sh by a human (gate G2)" ;; esac
  done < <(jq -r '.public_repo, .public_repo_final_name | select(. != "unset")' "$config")
fi
case "$cwd" in
  */.work/publish/*) case "$command" in *push*) block "pushing from .work/publish is gate G2 (human only)" ;; esac ;;
esac

# Demo freeze: after the freeze time nobody edits app/ unless the human started the session with FREEZE_OVERRIDE=1.
case "$tool" in
  Edit | Write)
    case "$path" in
      "$root"/app/* | app/*)
        if [ "${FREEZE_OVERRIDE:-}" != 1 ] && bash "$root/factory/clock.sh" --past freeze >/dev/null 2>&1; then
          block "app/ is frozen after the freeze time. Only a session started with FREEZE_OVERRIDE=1 may fix a broken demo."
        fi
        ;;
    esac
    ;;
esac

if [ "${FACTORY_ROLE:-}" = builder ]; then
  case "$tool" in
    Edit | Write) case "$path" in "$root"/app/* | app/*) ;; *) block "builder may edit only app/ (got: $path)" ;; esac ;;
    Bash) case "$command" in *"git push"* | *ship.sh* | *rollback.sh* | *wrangler* | *"gh "* | *deploy*) block "builder may not push, deploy or call GitHub; factory/run.sh ships after the scenarios pass" ;; esac ;;
  esac
fi
exit 0
