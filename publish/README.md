# GbrainX

A marketplace where Claude Code buys an expert's verified, secret-scrubbed memory when it keeps failing on the same error, and the expert earns a share of each purchase.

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

Level F, the working prototype: `packages/core` contains the shared processing (the four gates, packs and purchases), `packages/web` contains browser-side storage, `packages/local` is the local app and CLI (`gbrainx`), `packages/mcp` is the local MCP server (`gbrainx-mcp`), and `samples/` contains the demo data and checkout project. To run the local flow on your own GBrain, see the next section.

## Try it with your own GBrain

This is the whole flow on your machine: export your memory, compile a pack from it, let Claude Code search, buy and load the pack, then import the pack back into a GBrain. The local app and the MCP server run on your machine and do not call the deployed app. The one exception is B mode, described below, which sends page text to the model through `claude`.

You need Node.js 22 or later and, for the MCP steps, Claude Code.

1. Export a snapshot of your GBrain pages as Markdown. This only reads your GBrain: `gbrain export` writes into a new directory, refuses to overwrite anything, and never changes the brain. Export only the pages you would be willing to sell, for example with `--slug-prefix` or `--type`.

   ```sh
   gbrain export --dir ./my-brain-export --slug-prefix notes/payments/
   ```

2. Start the local app with the export folder. It listens on `127.0.0.1:4747` and keeps its data in `~/.gbrainx` (set `GBRAINX_STORE_DIR` to change that). The folder argument only seeds a store that does not exist yet.

   ```sh
   npx @takeokunn/gbrainx ./my-brain-export
   ```

3. Open `http://127.0.0.1:4747/app` and run the four gates: pruning (you confirm the paragraphs the app is unsure about), distillation, secret removal (you review the list of replaced values and confirm it) and effect measurement. The pack can be made only after all four pass, and the page shows the counts at each gate.

4. Register the MCP server in Claude Code. Keep the local app running; the server calls it on `127.0.0.1:4747` (set `GBRAINX_API_URL` to use another address).

   ```sh
   claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
   ```

   Then ask Claude Code something the pack covers, such as "my retry loop charges the customer twice". Claude Code calls `gbrainx.search`, and `gbrainx.buy` only when the match score is 0.5 or higher and the purchase is within the budget caps the local app enforces. `gbrainx.load` with a pack id returns the short summary, and with a page id it returns that one page. Loaded content is saved in `~/.gbrainx/cache`, so a second load needs no network call.

5. Import the pack into a GBrain when you want to keep it. This writes Markdown files with front matter into the target folder and keeps `[[wikilinks]]`. It stops when a file already exists unless you pass `--force`, and it never writes into GBrain itself: it prints the `gbrain import` command for you to run.

   ```sh
   npx @takeokunn/gbrainx import <pack-id> --to ./brain
   ```

   Imported pages are marked as purchased, so they are left out when you compile your own packs.

B mode uses the `claude` command (`claude -p`) for the model-assisted gate steps, so it needs a terminal where `claude` is already logged in; `GBRAINX_CLAUDE_EXECUTABLE` selects a different executable. The rule-based gates of A mode run in the browser and need no login.

The `npx` commands need the packages on npm; `.github/workflows/npm-publish.yml` publishes them when an `NPM_TOKEN` secret is set. Until they are there, run the same flow from a checkout:

```sh
pnpm --dir packages/mcp install --frozen-lockfile
pnpm build
node packages/local/bin/gbrainx.mjs ./my-brain-export
claude mcp add gbrainx -- node <repo>/packages/mcp/bin.js
node packages/local/bin/gbrainx.mjs import <pack-id> --to ./brain
```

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
| Human decisions | Recorded | D19 and D24 in `factory/DECISIONS.md` |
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

Register the exchange-API MCP server (`mcp/`, which talks to the deployed app) in Claude Code with a local path; it is not published to npm. The local-first server is `packages/mcp`, described above:

```sh
claude mcp add gbrainx -- node <repo>/mcp/bin.js
```

`GBRAINX_API_URL` and `GBRAINX_SESSION_ID` configure the server and the hook; see `relay/README.md`.

Deployment to Cloudflare is described in `DEPLOY.md`.

## About this repository

We developed in this repository while it was private. At submission time we replaced its history with this single snapshot commit and made it public. Research notes and drafts are not included.
