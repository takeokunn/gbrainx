#!/usr/bin/env bash
# PostToolUse: append one line per file edit so the demo can show the factory working.
set -euo pipefail

root="${CLAUDE_PROJECT_DIR:-$PWD}"
jq -c --arg role "${FACTORY_ROLE:-human-session}" \
  '{ts: (now | todate), stage: "edit", status: $role, detail: .tool_input.file_path}' \
  >>"$root/factory/log.jsonl"
