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

- `./ops loop` runs each stage as a headless Claude Code session and appends one JSON line per stage to `factory/log.jsonl`.
- `scenarios/*.sh` are acceptance checks written by a human. During development the builder agent cannot read them: `.claude/settings.json` denies it and `.claude/hooks/guard.sh` blocks shell access to them.
- `./ops verify` keeps a change only when the hidden-scenario pass count goes up and unit tests pass.
- Agents do not ask questions in chat. They write the question, the options and a recommended default to `factory/DECISIONS.md` and keep working.

| Gate | Decided by a human | Enforced by |
| --- | --- | --- |
| G1 Idea | Who the user is and which problem we solve | `spec/SPEC.md` header and `product` in `factory/profile.json` |
| G2 Publish | This public snapshot and the submitted URLs | After a secret scan, an agent runs `./ops publish push` and the Terraform apply; a human approves each in the permission prompt |

Everything else is automatic: `./ops ship` scans the diff with gitleaks and builds before every push, GitHub Actions builds again before it deploys, and `./ops rollback` restores the previous Worker version after a human approves it. Humans never type commands: every command goes through `./ops`, and the irreversible ones wait for a permission prompt. Nothing freezes development: the team kept shipping until the deadline while the submission work ran.

## Numbers

| Metric | Value | Source |
| --- | --- | --- |
| Hidden scenarios passed | TODO(first run -> final run) | `verify` lines in the factory log |
| One factory loop | TODO(minutes) | `spec` to `deploy` timestamps in the factory log |
| Human decisions | TODO(count) | `Decided` rows in `factory/DECISIONS.md` |
| Agent stops | TODO(count) | `Stops` rows in `factory/DECISIONS.md` |

## Built before the event

- The factory: `ops`, `factory/`, `CLAUDE.md`, and `.claude/` (settings, hooks, agents, commands, skills).
- TODO(anything else prepared before 2026-12-05, or delete this line)

## Built today

- TODO(the product in `app/`, the spec in `spec/SPEC.md`, and the hidden scenarios in `scenarios/`)

## Run it

```sh
pnpm -C app install --frozen-lockfile
./ops verify app local   # unit tests, then the hidden scenarios; prints a JSON verdict
```

Deployment to Cloudflare is described in `app/DEPLOY.md`.

## About this repository

We developed in this repository while it was private. At submission time we replaced its history with this single snapshot commit and made it public. Research notes and drafts are not included.
