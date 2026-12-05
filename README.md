# GbrainX

A marketplace where Claude Code buys an expert's verified, secret-scrubbed memory when it keeps failing on the same error, and the expert earns a share of each purchase.

- Live app: https://c0mpiled15-dev.bararararatty.workers.dev
- Event: c0mpiled-15: SanFransokyo #3 (2026-12-05)

## The problem

Coding agents loop on the same error. The fix often sits in an expert's private notes, but those notes mix in keys and internal details, so nobody can share them. GbrainX compiles an expert's notes into a pack: it keeps the expert pages, removes secrets, and checks that the agent solves a task with the pack that it fails without it. Claude Code finds, buys and loads a pack through MCP tools. The author sees the earnings.

## What works

The levels come from `spec/SPEC.md`: Level A is the deployed presentation demo, Level B is the server-side exchange API with its MCP server and relay, and Level F is the working prototype that runs on your own machine.

Level A, the presentation demo (deployed):

- `/` is the landing page for people who run agents, and `/sell` is the landing page for authors.
- `/demo` replays the three-screen story: the factory (compile and verify a pack), a Claude Code terminal session that searches, buys and loads the pack, and the author's earnings.
- The landing-page sign-up buttons open a Typeform popup once the deployment has the form IDs configured.

Level B, the exchange API, MCP server and relay:

- `/api/*` is served by the same Worker (`app/server/api/`), and `GET /health` returns `{"ok":true}`.
- `mcp/` is the earlier stdio MCP server, which talks to the deployed exchange API. Its tools search for packs, simulate whether a pack resolves an error, buy a pack and load a purchased one. For your own machine, use the local server `@takeokunn/gbrainx-mcp` (`gbrainx.search`, `gbrainx.buy`, `gbrainx.load`), described in "Try it with your own GBrain".
- `relay/hook.mjs` is a Claude Code hook that sends failed attempts and the solved event to the session event stream, after removing secrets. See `relay/README.md`.
- The Playwright suites in `e2e/` run against the deployed app.
- Without the `ANTHROPIC_API_KEY` secret the deployed app's compile gates return mock results.

Level F, the working prototype: `/app` is the browser version of the three screens, backed by browser storage. `packages/core` contains the shared processing (the four gates, packs and purchases), `packages/web` contains browser-side storage, `packages/local` is the local app and CLI (`gbrainx`), `packages/mcp` is the local MCP server (`gbrainx-mcp`), and `samples/` contains the sample brain pages, the canary strings and the checkout project. To run the local flow on your own GBrain, see "Try it with your own GBrain".

## Try it with your own GBrain

The local server can read an exported GBrain, and the MCP server can search, buy and load packs from its store. The CLI can import purchased packs into a GBrain folder. The `/app` screen currently uses browser storage and is not connected to the local store or model-assisted gates, even when it is served by the local server.

You need Node.js 22 or later, the `gbrain` command from your GBrain install (step 1), and, for the MCP steps, Claude Code.

Both packages are on npm: [`@takeokunn/gbrainx`](https://www.npmjs.com/package/@takeokunn/gbrainx) (the local app and the `gbrainx` command) and [`@takeokunn/gbrainx-mcp`](https://www.npmjs.com/package/@takeokunn/gbrainx-mcp) (the MCP server). The `npx` commands below fetch them. To run the same flow from a checkout instead, replace each `npx` command with the `node` command shown here:

```sh
pnpm install --frozen-lockfile
pnpm --dir packages/mcp install --frozen-lockfile
pnpm build
node packages/local/bin/gbrainx.mjs ./my-brain-export                       # step 2
claude mcp add gbrainx -- node <repo>/packages/mcp/bin.js                   # step 4
node packages/local/bin/gbrainx.mjs import <pack-id> --to ./brain           # step 5
```

1. Export a snapshot of your GBrain pages as Markdown. This only reads your GBrain: `gbrain export` writes into a new directory, refuses to overwrite anything, and never changes the brain. Export only the pages you would be willing to sell, for example with `--slug-prefix` or `--type`.

   ```sh
   gbrain export --dir ./my-brain-export --slug-prefix notes/payments/
   ```

2. Start the local app with the export folder. It listens on `127.0.0.1:4747` and keeps its data in `~/.gbrainx` (set `GBRAINX_STORE_DIR` to change that). The folder argument only seeds a store that does not exist yet.

   ```sh
   npx -y @takeokunn/gbrainx ./my-brain-export
   ```

3. Open `http://127.0.0.1:4747/app` to try the browser flow. Its packs and purchases stay in browser storage; they are not shared with the local server or MCP server.

4. Register the MCP server in Claude Code. Keep the local app running; the server calls it on `127.0.0.1:4747` (set `GBRAINX_API_URL` to use another address). A newly created local store contains sample packs; packs made in step 3 are not added to it.

   ```sh
   claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
   ```

   Ask Claude Code about a pack in the local store, for example "webhook signature verification failed" for a sample pack. Claude Code calls `gbrainx.search`, and `gbrainx.buy` only when the match score is 0.5 or higher and the purchase is within the budget caps the local app enforces. `gbrainx.load` with a pack id returns the short summary, and with a page id it returns that one page. Purchases move a balance inside the local store; no real payment is made. Loaded content is saved in `~/.gbrainx/cache`, so a second load needs no network call. `npx -y @takeokunn/gbrainx cache clear` empties that cache.

5. Import the pack into a GBrain when you want to keep it. This writes Markdown files with front matter into the target folder and keeps `[[wikilinks]]`. It stops when a file already exists unless you pass `--force`, and it never writes into GBrain itself: it prints the `gbrain import` command for you to run.

   ```sh
   npx -y @takeokunn/gbrainx import <pack-id> --to ./brain
   ```

   The pack id is a slug of the pack title, and `gbrainx.search` returns it as `id`.

   Imported pages are marked as purchased, so they are left out when you compile your own packs.

The local API provides model-assisted gate endpoints using `claude -p`; they require Claude Code to be logged in. `GBRAINX_CLAUDE_EXECUTABLE` selects a different executable. The `/app` screen does not yet call those endpoints.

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

Everything else is automatic: `./ops ship` scans the diff with gitleaks and builds before every push, GitHub Actions builds again before it deploys, and `./ops rollback` restores the previous Worker version after a human approves it.

## Numbers

| Metric | Value | Source |
| --- | --- | --- |
| Hidden scenario result per task | 0/1 on the first verify, 1/1 on the latest | `adopt` rows in the factory log: the first (`revert`, T1) and the last (`keep`, T21) |
| Tasks kept after verify | 20 of 22 verdicts | `adopt` rows with status `keep` or `adopt`, over all `adopt` rows |
| Push to deployed Worker | 98 s median (76–100 s, 27 pushes) | `ship ok` to `ship deployed` timestamps for the same commit in the factory log |
| Human decisions | 2 | D19 and D24 in `factory/DECISIONS.md` |
| Agent stops (halts that wait for a human) | 1 | `Stops` rows in `factory/DECISIONS.md` |

The count of 22 verdicts includes tasks that were verified more than once. The log does not record a spec-to-deploy loop time.

## Built before the event

- The factory: `ops`, `factory/`, `CLAUDE.md`, and `.claude/` (settings, hooks, agents, commands, skills).

## Built today

- The web app (`app/`, served by the Worker in `workers/`): the landing pages `/` and `/sell`, the presentation demo `/demo`, the browser prototype `/app`, and the exchange API under `/api/*`.
- The local tools: `packages/core` (the shared gates and packs), `packages/local` (the `gbrainx` app and CLI), `packages/mcp` (the `gbrainx-mcp` server), and `packages/web` (browser storage).
- The earlier exchange-API MCP server `mcp/`, the Claude Code hook in `relay/`, the Playwright suites in `e2e/`, and the sample data in `samples/`.
- All of the above was written by the factory from `spec/SPEC.md`.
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

Register the earlier exchange-API server (`mcp/`, not published to npm) in Claude Code with a local path:

```sh
claude mcp add gbrainx -- node <repo>/mcp/bin.js
```

`GBRAINX_API_URL` and `GBRAINX_SESSION_ID` configure the server and the hook; see `relay/README.md`.

Deployment to Cloudflare is described in `DEPLOY.md`.

## About this repository

We developed in this repository while it was private. At submission time we replaced its history with this single snapshot commit and made it public. Research notes and drafts are not included.
