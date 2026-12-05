# GbrainX

A marketplace where Claude Code buys an expert's verified, secret-scrubbed memory when it keeps failing on the same error, and the expert earns a share of each purchase.

- Demo video (90 seconds): TODO(video URL)
- Live app: https://c0mpiled15-dev.bararararatty.workers.dev
- Event: c0mpiled-15: SanFransokyo #3 (2026-12-05)

## The problem

Coding agents loop on the same error. The fix often sits in an expert's private notes, but those notes mix in keys and internal details, so nobody can share them. GbrainX compiles an expert's notes into a pack: it keeps the expert pages, removes secrets, and checks that the agent solves a task with the pack that it fails without it. Claude Code finds, buys and loads a pack through MCP tools. The author sees the earnings.

## What works

Level A, the presentation demo (deployed):

- `/` is the landing page for people who run agents, and `/sell` is the landing page for authors.
- `/demo` replays the three-screen story: the factory (compile and verify a pack), a Claude Code terminal session that searches, buys and loads the pack, and the author's earnings. The timings follow `spec/SPEC.md` (A-3, A-4).
- The landing-page sign-up buttons open a Typeform popup only when the repository variables `NEXT_PUBLIC_TYPEFORM_WAITLIST_ID` and `NEXT_PUBLIC_TYPEFORM_AUTHOR_ID` are set.

Level B, the exchange API, MCP server and relay:

- `/api/*` is served by the same Worker (`app/server/api/`), and `GET /health` returns `{"ok":true}`.
- `mcp/` is a stdio MCP server (`gbrainx-mcp`) with the tools `search`, `simulate`, `buy` and `mount`.
- `relay/hook.mjs` is a Claude Code hook that sends failed attempts and the solved event to the session event stream, after removing secrets. See `relay/README.md`.
- The Playwright suites in `e2e/` run against the deployed app: `e2e/demo.e2e.ts`, `e2e/lp.e2e.ts`, `e2e/live/` and `e2e/api/`.
- Without the `ANTHROPIC_API_KEY` secret the compile gates return mock results.

Level F, the working prototype: only `packages/core` (shared types and processing, with unit tests) is in the repository so far. `samples/` and the other packages listed in `spec/SPEC.md` (F-1) are not described here until they land.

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
| Hidden scenario result per task | 0/1 on the first verify, 1/1 on the latest | `adopt` rows in the factory log: the first (`revert`, T1) and the last (`keep`, T21) |
| Tasks kept after verify | 20 of 22 verdicts | `adopt` rows with status `keep` or `adopt`, over all `adopt` rows |
| Push to deployed Worker | 98 s median (76–100 s, 27 pushes) | `ship ok` to `ship deployed` timestamps for the same commit in the factory log |
| Human decisions | 0 | `Decided` rows in `factory/DECISIONS.md` |
| Agent stops | 1 | `Stops` rows in `factory/DECISIONS.md` |

The count of 22 verdicts includes tasks that were verified more than once. A spec-to-deploy loop time is not recorded in the log, so none is claimed.

## Built before the event

- The factory: `ops`, `factory/`, `CLAUDE.md`, and `.claude/` (settings, hooks, agents, commands, skills).

## Built today

- The product: `app/`, `workers/`, `mcp/`, `relay/`, `e2e/` and `packages/`, written by the factory from `spec/SPEC.md`.
- The hidden scenarios in `scenarios/`, written by a human.

## Run it

```sh
nix develop path:./nix -c pnpm install --frozen-lockfile
nix develop path:./nix -c pnpm typecheck
nix develop path:./nix -c pnpm lint
nix develop path:./nix -c pnpm test          # unit tests
nix develop path:./nix -c pnpm dev           # app and API on http://localhost:5173
```

End-to-end tests drive a browser against the deployed app by default. Point them at the local server with `E2E_BASE_URL`:

```sh
nix develop path:./nix -c pnpm exec playwright install chromium   # first run only
nix develop path:./nix -c pnpm e2e
E2E_BASE_URL=http://localhost:5173 nix develop path:./nix -c pnpm e2e
```

Register the MCP server in Claude Code with a local path (it is not published to npm):

```sh
claude mcp add gbrainx -- node <repo>/mcp/bin.js
```

`GBRAINX_API_URL` and `GBRAINX_SESSION_ID` configure the server and the hook; see `relay/README.md`.

Deployment to Cloudflare is described in `DEPLOY.md`.

## About this repository

We developed in this repository while it was private. At submission time we replaced its history with this single snapshot commit and made it public. Research notes and drafts are not included.
