#!/usr/bin/env bash
# PreToolUse guard. Exit 2 blocks the tool call and shows stderr to Claude.
# Permission rules match command text and do not stop shell reads such as `cat scenarios/x`, so the
# hidden-scenario, push, publish, human-approval and builder-scope rules are enforced here as well.
set -euo pipefail
input="$(cat)"
root="${CLAUDE_PROJECT_DIR:-$PWD}"
tool="$(jq -r '.tool_name // ""' <<<"$input")"
path="$(jq -r '.tool_input.file_path // .tool_input.path // ""' <<<"$input")"
command="$(jq -r '.tool_input.command // ""' <<<"$input")"
pattern="$(jq -r '.tool_input.pattern // ""' <<<"$input")"
cwd="$(jq -r '.cwd // ""' <<<"$input")"
block() { echo "$1" >&2; exit 2; }

# Other denylist rules inspect the original text, including reserved addresses.
denylist_match() (
  local patterns="$1" text="$2" dir status copies email_rule
  email_rule='[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}'
  dir="$(mktemp -d)" || return 2
  trap 'rm -rf "$dir"' EXIT
  printf '%s\n' "$patterns" >"$dir/patterns"
  printf '%s\n' "$text" >"$dir/text"
  if grep -Fxv -- "$email_rule" "$dir/patterns" >"$dir/other"; then :; else status=$?; [ "$status" -eq 1 ] || return 2; fi
  if copies="$(grep -Fxc -- "$email_rule" "$dir/patterns")"; then :; else status=$?; [ "$status" -eq 1 ] || return 2; fi
  if [ "$copies" -gt 1 ]; then printf '%s\n' "$email_rule" >>"$dir/other"; fi
  if [ -s "$dir/other" ]; then
    if grep -qIE -f "$dir/other" "$dir/text"; then return 0; else status=$?; [ "$status" -eq 1 ] || return 2; fi
  fi
  if grep -Fxq -- "$email_rule" "$dir/patterns"; then
    local -a node_cmd=(node)
    if ! command -v node >/dev/null; then
      command -v nix >/dev/null || return 2
      node_cmd=(nix develop "path:$root/nix" -c node)
    fi
    if "${node_cmd[@]}" -e '
      const fs = require("node:fs");
      const text = fs.readFileSync(process.argv[1], "utf8");
      const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
      for (const line of text.split("\n")) for (const match of line.matchAll(email)) {
        const domain = match[0].slice(match[0].lastIndexOf("@") + 1).toLowerCase();
        const remainder = line.slice(match.index + match[0].length);
        if (/^(?:[\p{L}\p{N}-]|\.[\p{L}\p{N}-])/u.test(remainder) ||
            !(["example.com", "example.org", "example.net"].includes(domain) ||
              [".example", ".test", ".invalid"].some((suffix) => domain.endsWith(suffix)))) process.exit(1);
      }
    ' "$dir/text"; then return 1; else status=$?; [ "$status" -eq 1 ] && return 0; return 2; fi
  else
    status=$?; [ "$status" -eq 1 ] || return 2
  fi
  return 1
)

# Only scenarios/ as a path counts; the word in a commit message or a Grep regex does not.
scenario_block="scenarios/ is human-only. Add a row to factory/DECISIONS.md instead."
if ! grep -qE "(^|[[:space:]/])ops[[:space:]]+verify([[:space:]]|$)" <<<"$command" &&
  grep -qE "(^|[^[:alnum:]_.-])scenarios/|(^|[[:space:]])scenarios[[:space:]]*($|[;|&])" <<<"$command"; then
  block "$scenario_block"
fi
case "$path" in scenarios | scenarios/* | */scenarios | */scenarios/*) block "$scenario_block" ;; esac
if [ "$tool" = Glob ]; then case "$pattern" in *scenarios*) block "$scenario_block" ;; esac; fi

# Destructive commands. ./ops loop starts the builder with bypassPermissions, so settings.json does not stop these.
if grep -qE "(^|[;&|[:space:]])(rm[[:space:]]+-[[:alpha:]]*[rR]|git[[:space:]]+(reset[[:space:]]+--hard|clean)|jj[[:space:]]+(abandon|undo|op[[:space:]]+(restore|revert))|sudo|dd[[:space:]]+if=|mkfs)" <<<"$command"; then
  block "destructive command; a human runs it if it is needed"
fi

# Every push to the private repo goes through ./ops ship, which scans for secrets and builds first.
case "$command" in
  *"git push"*) block "push with ./ops ship (secret scan and build run before the push)" ;;
esac

# Visibility goes through Terraform; ref and run deletions happen only inside ./ops publish push.
case "$command" in
  *--visibility* | *"gh run delete"* | *"-X DELETE"* | *"--method DELETE"*) block "visibility changes go through Terraform, and ref and run deletions only through ./ops publish push" ;;
esac
case "$cwd" in
  */.work/publish/*) case "$command" in *push*) block "pushing from .work/publish bypasses ./ops publish push" ;; esac ;;
esac

# Operations a human approves in the permission prompt (ask rules in settings.json): the G2 history replacement,
# Terraform apply (public visibility), local deploys and rollbacks, and anything named submission.
human_ops='(^|[^[:alnum:]_])ops[[:space:]]+(publish[[:space:]]+push|rollback)|wrangler[[:space:]]+(deploy|rollback|versions[[:space:]]+(upload|deploy))([[:space:]]|$)|wrangler[[:space:]]+d1[[:space:]].*--remote|run[[:space:]]+deploy([[:space:]]|$)|terraform[^;&|]*[[:space:]]apply|CLOUDFLARE_ENV=submission|--env[= ]submission|-e[[:space:]]+submission|c0mpiled15-submission'
if [ "$tool" = Bash ] && grep -qE "$human_ops" <<<"$command"; then
  # claude -p denies ask rules on its own; the builder is blocked here too, so neither depends on the mode.
  if [ "${FACTORY_ROLE:-}" = builder ]; then block "builder may not deploy, roll back, publish or apply; the lead does it after a human approves"; fi
  # The ask rules match ./ops in this exact form; another spelling could miss them.
  if grep -qE "ops[[:space:]]+(publish[[:space:]]+push|rollback)" <<<"$command" &&
    ! grep -qE "^\./ops (publish push|rollback( [[:alnum:]-]+)?)$" <<<"$command"; then
    block "run it exactly as ./ops publish push or ./ops rollback [<version-id>], alone, so the human approval prompt appears"
  fi
  # Ask the human even if a settings rule misses this spelling. Ask rules prompt in every mode, bypassPermissions included.
  jq -cn '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "needs a human approval (CLAUDE.md, human approvals)"}}'
  exit 0
fi

# Personal data, private names and secrets are never written anywhere in the repository: its whole
# history goes public at submission (./ops publish push replaces it, but GitHub may keep old commits by SHA).
case "$tool" in
  Edit | Write | MultiEdit)
    case "$path" in
      */publish/denylist.* | publish/denylist.*) ;;
      *)
        text="$(jq -r '[.tool_input.content, .tool_input.new_string, (.tool_input.edits // [] | .[].new_string)] | map(select(. != null)) | join("\n")' <<<"$input")"
        if [ -n "$text" ]; then
          patterns="$(grep -hvE '^[[:space:]]*(#|$)' "$root/publish/denylist.example" "$root/publish/denylist.local" 2>/dev/null || true)"
          rc=0
          denylist_match "$patterns" "$text" || rc=$?
          case "$rc" in
            0) block "the new text matches publish/denylist (personal data or a private name). Do not write it into the repository." ;;
            1) ;;
            *) block "publish/denylist has a pattern grep cannot read; fix the list before editing" ;;
          esac
          if command -v gitleaks >/dev/null && ! gitleaks stdin --no-banner --redact <<<"$text" >/dev/null 2>&1; then
            block "gitleaks found a secret in the new text. Use the name of the variable, never its value."
          fi
        fi
        ;;
    esac
    ;;
esac

if [ "${FACTORY_ROLE:-}" = builder ]; then
  case "$tool" in
    Edit | Write)
      relative="${path#"$root"/}"
      case "$relative" in /* | ../* | */../* | */..) block "builder path escapes the project" ;; esac
      case "$relative" in
        app/* | public/* | workers/* | package.json | pnpm-lock.yaml | pnpm-workspace.yaml | .node-version | react-router.config.ts | vite.config.ts | vitest.config.ts | tsconfig.json | tsconfig.cloudflare.json | tsconfig.node.json | worker-configuration.d.ts | wrangler.json) ;;
        *) block "builder may edit only application paths (got: $path)" ;;
      esac ;;
    Bash)
      case "$command" in *"git push"* | *wrangler* | *"gh "* | *deploy*) block "builder may not push, deploy or call GitHub; ./ops loop ships after the scenarios pass" ;; esac
      if grep -qE "(^|[[:space:]/])ops[[:space:]]+(ship|loop|lanes?|rollback|publish)" <<<"$command"; then block "builder may not ship, publish, manage lanes or start another loop"; fi
      ;;
  esac
fi
exit 0
