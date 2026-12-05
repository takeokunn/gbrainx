# GbrainX

A marketplace where Claude Code buys an expert's verified, secret-scrubbed memory when it keeps failing on the same error, and the expert earns a share of each purchase.

- Live app: https://c0mpiled15-dev.bararararatty.workers.dev
- Event: c0mpiled-15: SanFransokyo #3 (2026-12-05)

## The problem

Coding agents loop on the same error. The fix often sits in an expert's private notes, but those notes mix in keys and internal details, so nobody can share them. GbrainX compiles the notes into a pack: it keeps the expert pages, removes secrets, and checks that an agent solves a task with the pack that it fails without it. Claude Code finds, buys and loads a pack through MCP tools, and the author sees the earnings.

## What works

The levels come from `spec/SPEC.md`.

Level A, the presentation demo (deployed):

- `/` is the landing page for people who run agents, and `/sell` is the one for authors. Their sign-up buttons open a Typeform popup once the deployment has the form IDs.
- `/demo` replays the three-screen story: the factory (compile and verify a pack), a Claude Code session that searches, buys and loads the pack, and the author's earnings.

Level B, the exchange API, MCP server and relay:

- `/api/*` is served by the same Worker (`app/server/api/`), and `GET /health` returns `{"ok":true}`. The compile gates use Anthropic when `ANTHROPIC_API_KEY` is set, otherwise OpenAI when `OPENAI_API_KEY` is set. Set `LLM_PROVIDER` to `anthropic` or `openai` to choose explicitly; without a usable key or with an invalid provider, the gates return mock results.
- `mcp/` is the earlier stdio MCP server for the deployed API (search, simulate, buy, load). It is not on npm. For your own machine use `@takeokunn/gbrainx-mcp` (below).
- `relay/hook.mjs` is a Claude Code hook that sends failed attempts and the solved event to the session event stream after removing secrets. See `relay/README.md`.
- The Playwright suites in `e2e/` run against the deployed app.

Level F, the working prototype:

- `/app` is the browser version of the three screens, backed by browser storage.
- `packages/core` holds the shared gates, packs and purchases, `packages/web` the browser storage, `packages/local` the local app and CLI (`gbrainx`), and `packages/mcp` the local MCP server (`gbrainx-mcp`).
- `samples/` holds sample brain pages, canary strings and a checkout project.

## Try it with your own GBrain

The local app reads an exported GBrain, the MCP server searches, buys and loads packs from its store, and the CLI imports purchased packs into a GBrain folder. The `/app` screen keeps its data in browser storage and is not connected to the local store or the model-assisted gates.

You need Node.js 22.13 or later, the `gbrain` command (step 1) and, for the MCP steps, Claude Code. Both packages are on npm: [`@takeokunn/gbrainx`](https://www.npmjs.com/package/@takeokunn/gbrainx) and [`@takeokunn/gbrainx-mcp`](https://www.npmjs.com/package/@takeokunn/gbrainx-mcp). To run from a checkout instead, replace each `npx` command with the `node` command here:

```sh
pnpm install --frozen-lockfile
pnpm --dir packages/mcp install --frozen-lockfile   # packages/mcp has its own lockfile
pnpm build                                          # builds the web app (build/) that the local app serves
node packages/local/bin/gbrainx.mjs ./my-brain-export                       # step 2
claude mcp add gbrainx -- node <repo>/packages/mcp/bin.js                   # step 4
node packages/local/bin/gbrainx.mjs import <pack-id> --to ./brain           # step 5
```

1. Export your pages as Markdown with the `gbrain` command from [GBrain](https://github.com/garrytan/gbrain). This only reads your GBrain: `gbrain export` writes into a new directory and refuses to overwrite anything. Export only pages you would be willing to sell.

   ```sh
   gbrain export --dir ./my-brain-export --slug-prefix notes/payments/
   ```

2. Start the local app with the export folder. It listens on `127.0.0.1:4747` and keeps its store in `~/.gbrainx` (`GBRAINX_STORE_DIR` changes that). The folder only seeds a store that does not exist yet.

   ```sh
   npx -y @takeokunn/gbrainx ./my-brain-export
   ```

3. Open `http://127.0.0.1:4747/app` for the browser flow.

4. Register the MCP server in Claude Code while the local app runs (`GBRAINX_API_URL` selects another address). A new store contains sample packs; packs made in step 3 are not added to it.

   ```sh
   claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
   ```

   Ask Claude Code about a sample pack, for example "webhook signature verification failed". It calls `gbrainx.search`, then `gbrainx.buy` only when the match score is 0.5 or higher and the purchase is within the budget caps. `gbrainx.load` returns a pack summary, or one page when given a page id. Purchases move a balance inside the local store; no real payment is made. Loaded content is cached in `~/.gbrainx/cache`, so a second load needs no network call, and `npx -y @takeokunn/gbrainx cache clear` empties it.

5. Import the pack into a GBrain. This writes Markdown files with front matter into the target folder, keeps `[[wikilinks]]`, and stops when a file exists unless you pass `--force`. It prints the `gbrain import` command for you to run and never writes into GBrain itself. Imported pages are marked as purchased, so they are left out when you compile your own packs.

   ```sh
   npx -y @takeokunn/gbrainx import <pack-id> --to ./brain
   ```

   The pack id is a slug of the pack title, and `gbrainx.search` returns it as `id`.

The local API also has model-assisted gate endpoints that run `claude -p`, so they need a logged-in Claude Code (`GBRAINX_CLAUDE_EXECUTABLE` selects another executable). The `/app` screen does not call them yet.

## The software factory

The factory turns one spec file into a verified, deployed app. Humans change the spec and approve it; agents write the code.

```
spec/SPEC.md -> human approval -> plan -> build -> hidden scenarios -> deploy
                                           ^              |
                                           +--- fails ----+
```

- `./ops loop` runs each stage as a headless Claude Code session and appends one JSON line per stage to `factory/log.jsonl`.
- `scenarios/*.sh` are acceptance checks written by a human. The builder agent cannot read them: `.claude/settings.json` denies it and `.claude/hooks/guard.sh` blocks shell access.
- `./ops verify` keeps a change only when the hidden-scenario pass count goes up and unit tests pass.
- Agents do not ask questions in chat. They write the question, the options and a recommended default to `factory/DECISIONS.md` and keep working.

| Gate | Decided by a human | Enforced by |
| --- | --- | --- |
| G1 Idea | Who the user is and which problem we solve | `spec/SPEC.md` header and `product` in `factory/profile.json` |
| G2 Publish | Making the repository public and the submitted URLs | A secret scan (`./ops publish scan`) comes first. A human runs the publish step (P2) and the Terraform apply. The operator later restored the commit history of the public `main`; see "About this repository" |

Everything else is automatic: `./ops ship` scans the diff with gitleaks and builds before every push, GitHub Actions builds again before it deploys, and `./ops rollback` restores the previous Worker version after a human approves it.

## Numbers

| Metric | Value | Source |
| --- | --- | --- |
| Hidden scenario result per task | 0/1 on the first verify, 1/1 on the latest | `adopt` rows in the factory log: the first (`revert`, T1) and the last (`keep`, T21) |
| Tasks kept after verify | 20 of 22 verdicts | `adopt` rows with status `keep` or `adopt`, over all `adopt` rows |
| Push to deployed Worker | 98 s median (76–100 s, 27 pushes) | `ship ok` to `ship deployed` timestamps for the same commit in the factory log |
| Human decisions | 2 | D19 and D24 in `factory/DECISIONS.md` |
| Agent stops (halts that wait for a human) | 1 | `Stops` rows in `factory/DECISIONS.md` |

The 22 verdicts include tasks verified more than once. The log does not record a spec-to-deploy loop time.

## Built before the event

- The factory: `ops`, `factory/`, `CLAUDE.md`, and `.claude/` (settings, hooks, agents, commands, skills).

## Built today

- The web app (`app/`, served by the Worker in `workers/`): `/`, `/sell`, `/demo`, `/app` and `/api/*`.
- The local tools in `packages/`, the earlier MCP server `mcp/`, the hook in `relay/`, the Playwright suites in `e2e/` and the data in `samples/`. The factory wrote all of it from `spec/SPEC.md`.
- The hidden scenarios in `scenarios/`, written by a human.

## Run it

```sh
nix develop path:./nix -c pnpm install --frozen-lockfile
nix develop path:./nix -c pnpm typecheck
nix develop path:./nix -c pnpm lint
nix develop path:./nix -c pnpm test          # unit tests
nix develop path:./nix -c pnpm dev           # app and API on http://localhost:5173
```

End-to-end tests drive a browser against the deployed app by default; `E2E_BASE_URL` points them elsewhere:

```sh
nix develop path:./nix -c pnpm exec playwright install chromium   # first run only
nix develop path:./nix -c pnpm e2e
E2E_BASE_URL=http://localhost:5173 nix develop path:./nix -c pnpm e2e
```

The earlier server in `mcp/` (tools search, simulate, buy, load, against the deployed API) is the one the relay rules in `relay/README.md` assume. Register it with `claude mcp add gbrainx -- node <repo>/mcp/bin.js`. `GBRAINX_API_URL` and `GBRAINX_SESSION_ID` configure it and the hook; the default `GBRAINX_API_URL` is the deployed app here and `127.0.0.1:4747` in `@takeokunn/gbrainx-mcp`. Deployment to Cloudflare is described in `DEPLOY.md`.

## About this repository

The history keeps the commits made while the factory (`factory/`, `.claude/`) and the app were built in private. The commit titled "Submission snapshot" marks the point where the repository became public, and the commits after it are changes made after publication. The tree at that snapshot leaves out research notes and drafts; earlier commits may contain them.
