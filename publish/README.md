# TODO(product name)

TODO(one sentence: who has which problem today, and what changes when they use this product)

- Demo video (90 seconds): TODO(video URL)
- Live app: TODO(app URL)
- Event: c0mpiled-15: SanFransokyo #3 (2026-12-05)

## The software factory

The factory turns one spec file into a verified, deployed app. Humans change the spec and approve it; agents write the code.

```
spec/SPEC.md -> human approval -> plan -> build -> hidden scenarios -> deploy
                                           ^              |
                                           +--- fails ----+
```

- `factory/run.sh` runs each stage as a headless Claude Code session and appends one JSON line per stage to `factory/log.jsonl`.
- `scenarios/*.sh` are acceptance checks written by a human. During development the builder agent cannot read them: `.claude/settings.json` denies it and `.claude/hooks/guard.sh` blocks shell access to them.
- `factory/adopt.sh` keeps a change only when the hidden-scenario pass count goes up and unit tests pass.
- Agents do not ask questions in chat. They write the question, the options and a recommended default to `factory/DECISIONS.md` and keep working.

| Gate | Decided by a human | Enforced by |
| --- | --- | --- |
| G1 Idea | Who the user is and which problem we solve | `spec/SPEC.md` header and `product` in `factory/profile.json` |
| G2 Publish | This public snapshot and the submitted URLs | After a secret scan, a human runs `bash publish/push.sh` and makes the repository public |

Everything else is automatic: `factory/ship.sh` scans the diff with gitleaks and builds before every push, GitHub Actions builds again before it deploys, and `factory/rollback.sh` restores the previous Worker version. Nothing freezes development: the team kept shipping until the deadline while the submission work ran.

## Numbers

| Metric | Value | Source |
| --- | --- | --- |
| Hidden scenarios passed | TODO(first run -> final run) | `verify` lines in the factory log |
| One factory loop | TODO(minutes) | `spec` to `deploy` timestamps in the factory log |
| Human decisions | TODO(count) | `Decided` rows in `factory/DECISIONS.md` |
| Agent stops | TODO(count) | `Stops` rows in `factory/DECISIONS.md` |

## Built before the event

- The factory: `factory/*.sh`, `CLAUDE.md`, and `.claude/` (settings, hooks, agents, commands, skills).
- TODO(anything else prepared before 2026-12-05, or delete this line)

## Built today

- TODO(the product in `app/`, the spec in `spec/SPEC.md`, and the hidden scenarios in `scenarios/`)

## Run it

```sh
pnpm -C app install --frozen-lockfile
bash factory/verify.sh app scenarios   # unit tests, then the hidden scenarios
```

Deployment to Cloudflare is described in `app/DEPLOY.md`.

## About this repository

We developed in this repository while it was private. At submission time we replaced its history with this single snapshot commit and made it public. Research notes and drafts are not included.
