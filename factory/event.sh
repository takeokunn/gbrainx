#!/usr/bin/env bash
# Append one event to factory/log.jsonl in the same shape factory/run.sh writes.
# Usage: bash factory/event.sh <stage> <status> [detail...]
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
if [ $# -lt 2 ]; then
  echo "usage: bash factory/event.sh <stage> <status> [detail...]" >&2
  exit 2
fi
stage="$1"
status="$2"
shift 2
jq -cn --arg ts "$(date -u +%FT%TZ)" --arg stage "$stage" --arg status "$status" --arg detail "$*" \
  '{ts: $ts, stage: $stage, status: $status, detail: $detail}' >>"$root/factory/log.jsonl"
