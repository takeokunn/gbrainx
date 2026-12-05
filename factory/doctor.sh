#!/usr/bin/env bash
# Session-start check. One line per check; exits 1 when a required tool or file is missing.
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
fail=0
ok() { echo "ok   $*"; }
ng() {
  echo "FAIL $*"
  fail=1
}
warn() { echo "warn $*"; }

# gitleaks is required because factory/ship.sh refuses to push without a secret scan.
for c in claude jq node pnpm jj gitleaks; do
  if command -v "$c" >/dev/null 2>&1; then ok "$c found"; else ng "$c not found"; fi
done

if jq empty "$root/factory/profile.json" 2>/dev/null; then
  ok "factory/profile.json parses"
  unset_keys="$(jq -r '[.team, .product] | map(to_entries[] | select(.value == "unset") | .key) | join(", ")' "$root/factory/profile.json")"
  if [ -n "$unset_keys" ]; then warn "factory/profile.json unset: $unset_keys"; fi
else
  ng "factory/profile.json does not parse"
fi

if jq empty "$root/factory/state.json" 2>/dev/null; then ok "factory/state.json parses"; else ng "factory/state.json does not parse"; fi

if [ -f "$root/spec/SPEC.md" ]; then
  ok "spec/SPEC.md exists"
  if grep -q '<' "$root/spec/SPEC.md"; then warn "spec/SPEC.md still has <placeholders>"; fi
else
  ng "spec/SPEC.md missing"
fi

count="$(find "$root/scenarios" -maxdepth 1 -name '*.sh' 2>/dev/null | wc -l | tr -d ' ')"
if [ "$count" -ge 1 ]; then ok "$count hidden scenario files"; else ng "no hidden scenario files"; fi
if [ "$count" -lt 10 ]; then warn "fewer than 10 hidden scenarios ($count)"; fi

if [ -f "$root/app/DEPLOY.md" ]; then ok "app/DEPLOY.md exists"; else warn "app/DEPLOY.md not written yet (the app session owns it)"; fi
if [ "$(jq -r '.deploy.command' "$root/factory/profile.json" 2>/dev/null)" = unset ]; then warn "deploy.command in factory/profile.json is unset"; fi
if [ "$(jq -r '.deploy.dev_url' "$root/factory/profile.json" 2>/dev/null)" = unset ]; then warn "deploy.dev_url in factory/profile.json is unset; ship.sh cannot smoke-test"; fi
if [ -f "$root/publish/config.json" ]; then
  if jq empty "$root/publish/config.json" 2>/dev/null; then ok "publish/config.json parses"; else ng "publish/config.json does not parse"; fi
  if [ ! -f "$root/publish/denylist.local" ]; then warn "publish/denylist.local missing; publish/scan.sh will fail until it exists"; fi
fi

bash "$root/factory/clock.sh" || ng "factory/clock.sh failed"
exit "$fail"
