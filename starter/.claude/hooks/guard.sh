#!/usr/bin/env bash
# PreToolUse guard. Exit 2 blocks the tool call and shows stderr to Claude.
# Permission deny rules do not stop shell reads such as `cat scenarios/x`, so the
# hidden-scenario and builder-scope rules are enforced here as well.
set -euo pipefail

input="$(cat)"
root="${CLAUDE_PROJECT_DIR:-$PWD}"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
path="$(jq -r '.tool_input.file_path // .tool_input.path // ""' <<<"$input")"
command="$(jq -r '.tool_input.command // ""' <<<"$input")"
pattern="$(jq -r '.tool_input.pattern // ""' <<<"$input")"

block() {
  echo "$1" >&2
  exit 2
}

# G3: hidden scenarios are human-only. Running the verifier is the one allowed contact.
case "$command" in
  *factory/verify.sh*) ;;
  *scenarios*) block "scenarios/ is human-only (gate G3). Add a row to factory/DECISIONS.md instead." ;;
esac
case "$path $pattern" in
  *scenarios*) block "scenarios/ is human-only (gate G3). Add a row to factory/DECISIONS.md instead." ;;
esac

# The factory's builder may change the app only. Spec, scenarios, and factory scripts stay human-owned.
if [ "${FACTORY_ROLE:-}" = builder ]; then
  case "$tool" in
    Edit | Write)
      case "$path" in
        "$root"/app/* | app/*) ;;
        *) block "builder may edit only app/ (got: $path)" ;;
      esac
      ;;
    Bash)
      case "$command" in
        *"git push"* | *vercel* | *deploy.sh*) block "builder may not push or deploy (gate G5)" ;;
      esac
      ;;
  esac
fi

exit 0
