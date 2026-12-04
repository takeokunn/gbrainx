# Software Factory starter

The factory takes one spec file and produces a deployed, verified app. A human approves the spec once; nobody edits the code.

```
spec/SPEC.md ──> approve ──> plan ──> build ──> verify ──> review ──> deploy
                                       ^          │
                                       └─ fails ──┘   (hidden scenarios feed back)
```

- `factory/run.sh` runs the loop. It first shows the spec diff (or the whole spec outside git) and waits for `y`. Each later stage is a headless `claude -p` call. Every stage appends one JSON line to `factory/log.jsonl`.
- `factory/verify.sh` runs `npm test` in `app/`, then every `scenarios/*.sh`. The scenarios stay outside `app/`, and the builder prompt never includes them.
- `factory/deploy.sh` is optional. If it exists and is executable, it gets the app directory and must print the public URL.

## Run

```sh
# requirements: claude (Claude Code), jq, node/npm
MAX_ROUNDS=3 BUDGET_USD=2 ./factory/run.sh
APPROVE=0 ./factory/run.sh   # rehearsal run without the approval prompt
tail -f factory/log.jsonl | jq -r '"\(.ts) \(.stage) \(.status)"'   # live view for the demo video
```

## Before the event

1. Write `spec/SPEC.md` for the chosen idea.
2. Replace `scenarios/01-example.sh` with end-to-end checks the builder must pass without seeing them.
3. Add `factory/deploy.sh` (for example `npx vercel --prod --yes` inside the app directory).

## Status

- `bash -n` and shellcheck pass on all scripts.
- The loop has not been run end to end against a real spec.
- Whether the builder can read files outside `app/` depends on Claude Code's permission rules. Run once and check before relying on the scenarios staying hidden.
