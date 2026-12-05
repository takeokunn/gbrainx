#!/usr/bin/env bash
# Put the previous version of a Worker back live, then smoke-test it.
# Usage: bash factory/rollback.sh <dev|submission> [version-id]
# Without a version id, wrangler rolls back to the version uploaded before the latest one.
# Needs local Cloudflare credentials (wrangler login or CLOUDFLARE_API_TOKEN). The next push redeploys.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
env="${1:-}"
case "$env" in
  dev) url="$(jq -r '.deploy.dev_url' "$root/factory/profile.json")" ;;
  submission) url="$(jq -r '.expected_url' "$root/publish/config.json")" ;;
  *) echo "usage: bash factory/rollback.sh <dev|submission> [version-id]" >&2; exit 2 ;;
esac
worker="$(jq -r '.name' "$root/app/wrangler.json")-$env"
args=()
if [ -n "${2:-}" ]; then args+=("$2"); fi
# --message skips wrangler's interactive confirmation.
(cd "$root/app" && npx wrangler rollback ${args[@]+"${args[@]}"} --name "$worker" --message "rollback via factory/rollback.sh")
bash "$root/factory/event.sh" rollback ok "$worker" >/dev/null 2>&1 || true
if [ "$url" != unset ]; then bash "$root/publish/smoke.sh" "$url"; fi
