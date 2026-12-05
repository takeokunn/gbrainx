# Factory plan

Only the orchestrator writes this file. Each row is one task. The procedure is in `.claude/skills/factory-loop/SKILL.md`.

## Queue

- Status is one of `todo`, `doing`, `shipped`, `reverted`, or `held`.
- Scope is a glob of paths allowed for editing. If empty, move the task to `Held` instead of assigning it.
- Shared is `yes` for tasks touching shared files; the orchestrator ships those tasks.

| id | Target (SPEC section, failed scenario, finding) | Scope | Shared | Lane | Status |
| --- | --- | --- | --- | --- | --- |
| T0 | Contracts and foundation (types, dictionary, screen shell, `/demo` registration, font) | `app/demo/model.ts`, `app/demo/i18n.ts`, `app/routes/demo.tsx`, `app/routes.ts`, `app/root.tsx` | yes | - | shipped |
| T1 | State, timing, and fixed data (SPEC A-3) | `app/demo/use-demo.ts`, `app/demo/controller.ts`, `app/demo/*.test.ts` | no | 1 | shipped |
| T2 | Header (A-1 header row and progress bar) | `app/demo/header.tsx`, `app/demo/header.test.tsx` | no | 1 | shipped |
| T3 | Factory screen (all rows in A-1) | `app/demo/factory-view.tsx`, `app/demo/factory/**` | no | 2 | shipped |
| T4 | Live screen (all cells in A-2) | `app/demo/agent-view.tsx`, `app/demo/agent/**` | no | 3 | shipped |
| T5 | LP (A-5, including the LP Japanese and English dictionary) | `app/routes/home.tsx`, `app/lp/**` | no | 3 | shipped |
| T0b | Level B contracts (types, API entry point, `/api/*` registration) | `app/server/types.ts`, `app/server/api/handler.ts`, `app/routes/api.ts`, `app/routes.ts` | yes | - | shipped |
| T8 | B2 secret removal and mock demo data (memory pages, session logs) | `app/server/scrub/**`, `app/server/demo-data/**` | no | 2 | shipped |
| T8b | Fix secret detection | `app/server/scrub/**` | no | 2 | shipped |
| T9+T10 | B3 distillation and B4 pruning classification (Claude API, mock on failure) | `app/server/distill/**`, `app/server/prune/**` | no | 1 | shipped |
| T11 | B-3 Exchange API, ledger, wallet (in-memory by default) | `app/server/api/**`, `app/server/ledger/**` | no | 1 | shipped |
| T12 | MCP server (stdio, search/simulate/buy/load; `mcp/`; legacy server not published to npm) | `mcp/**` | no | Next free lane | shipped |
| T7 | `?mode=mock|live` switch | Connection in `app/demo/live/**`, `app/demo/use-demo.ts` | no | 1 | shipped |
| T7b | Fix T7 and T12 acceptance findings | `app/demo/**`, `mcp/**` | no | 1 | shipped |
| T13 | Session relay (hook, `/sessions/:id/events`) | `mcp/hook/**`, `app/server/session/**`, `relay/**` | no | Next free lane | shipped |
| T17 | E2E infrastructure and public URL verification (level A, level B) | `e2e/**`, e2e entries and dependencies in `package.json`, `pnpm-lock.yaml` | no | Next free lane | shipped |
| T18 | Fix acceptance findings | `app/demo/**`, `app/lp/**`, `e2e/**` | no | Next free lane | shipped |
| T19 | Wire compile gate and scrub input | `app/server/api/**` | no | 1 | shipped |
| T20 | Fix T9/T10/T11 acceptance findings | `app/server/**` | no | 1 | shipped |
| T21 | Level B E2E | `e2e/**` | no | 1 | shipped (`e2e/api/level-b.e2e.ts`, `e2e/api/mcp-relay.e2e.ts`; tests using public URL SSE are `test.skip`, D12) |
| T15/T16/A-4 | Japanese and English support, design principles, public URL verification | Determined by verification target | no | - | shipped (dictionaries in `app/demo/i18n.ts`, `app/lp/i18n.ts`; checks in `e2e/demo.e2e.ts`, `e2e/lp.e2e.ts`, `./ops smoke`) |
| Live E2E | Run live E2E against the public URL and report to the live commentary | Determined by verification procedure | no | - | held (waiting to run against the public URL) |
| T14 | E2E on a real machine (Claude Code, run locally by a human) | Instructions | no | - | held (human task) |
| T6 | Publication and backup (pass A-4 at the public URL, 90-second recording) | After T2–T5; recording by a human | no | - | held (human task) |

## Additional specifications

Handoff task numbers use a different scheme from this run. Typeform is included in T25.

| id | Target | Scope | Shared | Lane | Status |
| --- | --- | --- | --- | --- | --- |
| T23 | Incorporate additional specifications, screen materials, and fixed data | `spec/**`, `factory/plan.md` | yes | 1 | shipped (`spec/SPEC.md`, `spec/data/`, `spec/design/`) |
| T24 | Rebuild the three `/demo` screens | `app/demo/**`, `app/routes/demo.tsx` | no | 2 | shipped (`app/demo/factory-view.tsx`, `agent-view.tsx`, `earnings-view.tsx`) |
| T25 | `/` and `/sell` and the Typeform flow | `app/lp/**`, `app/routes/home.tsx`, `app/routes/sell.tsx`, `app/routes.ts`, `package.json`, `pnpm-lock.yaml` | yes | 3 | shipped |
| T26 | Fix secret removal | `app/server/scrub/**` | no | - | withdrawn (secret removal moved to `packages/core/src/scrub.ts`, where D32 and D33 were applied) |
| T27 | Fix relay | `relay/**` | no | 5 | shipped (`relay/hook.mjs`, `relay/hook.test.js`) |
| T29 | Rename mount to load throughout (after T21 and T27 ship) | API, MCP, relay, SessionEvent types, tests, E2E | no | - | shipped |

## Runs

| Time | id | Ship commit | verdict | Pass count | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-05T02:29Z | trial-T1 | Before history replacement | adopt | 1/1 | Trial run. Lane 1. The first and second runs of `./ops verify .work/lane-1 T1` were invalid due to an `ops` relative path bug (recorded as `revert`, then canceled). The first run after the fix yielded adopt; unit tests passed |
| 2026-12-05T02:29Z | trial-T2 | Before history replacement | Same verify as trial-T1 above (one run against main including T1 and T2) | | Trial run. Lane 2. No separate verify for T2 |
| 2026-12-05T05:10Z | T1 | Before history replacement | adopt | 1/1 | Production run. Lane 1 (Codex). Unit tests passed |
| 2026-12-05T05:10Z | T2 | Before history replacement | Not measured | | Production run. Lane 1 (Codex) |
| 2026-12-05T05:10Z | T3 | Before history replacement | keep | 1/1 | Production run. Lane 2 (Claude) |
| 2026-12-05T05:11Z | T4 | Before history replacement | keep | 1/1 | Production run. Lane 3 (Claude) |
| | T5 | Before history replacement | Not measured | | Incorporated from main@origin. Check commit description |
| | T8/T8b | Before history replacement | Awaiting acceptance | | Incorporated from main@origin. T8b awaiting acceptance |
| | T9/T10/T11/T12/T13/T17 | Before history replacement | Awaiting acceptance | | Incorporated from main@origin. T13 awaiting acceptance |
| | T18 | Before history replacement | Awaiting acceptance | | Incorporated from main@origin |
| | T7/T7b | Before history replacement | Awaiting acceptance | | Incorporated from main@origin. T7b handles demo and MCP live failure |
| | T19 | Before history replacement | Awaiting acceptance | | Compile gate wiring and LLM input scrub incorporated from main@origin. Awaiting acceptance |
| | T20 | Before history replacement | Awaiting acceptance | | Incorporated from main@origin |

Commit IDs are omitted from this table because the history replacement for publication (P2) removed them.

## Held

| id | Reason held | Condition for resumption |
| --- | --- | --- |
| T14 | Requires Claude Code and an API key on a human's machine | T11–T13 enter main and the human starts work |
| T6 | The 90-second recording is a human task | The human records it |
| Live E2E | Public URL SSE closes with zero events, so E2E tests using SSE are `test.skip` (D12) | Public URL SSE is fixed |
| B5 | SPEC says not to build it on the day | None |

- Trial run remnant: retain T2's `/health`.
