# @takeokunn/gbrainx

The local app and command line for GbrainX, a marketplace for verified, secret-scrubbed [GBrain](https://github.com/garrytan/gbrain) memory packs. It serves the compile gates that turn exported GBrain pages into packs, serves packs to Claude Code through [`@takeokunn/gbrainx-mcp`](https://www.npmjs.com/package/@takeokunn/gbrainx-mcp), and imports purchased packs into a GBrain folder.

## Quick start

Requires Node.js 22.13 or later.

```sh
npx -y @takeokunn/gbrainx [brain-directory]
```

Open <http://127.0.0.1:4747/app>. The optional `brain-directory` is a folder of exported Markdown pages (for example from `gbrain export --dir ./my-brain-export`). It only seeds a store that does not exist yet.

To let Claude Code search, buy and load packs from the running app:

```sh
claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
```

## Commands

| Command | What it does |
| --- | --- |
| `npx -y @takeokunn/gbrainx [brain-directory]` | Start the app and its local API on `127.0.0.1:4747`. |
| `npx -y @takeokunn/gbrainx import <packId> [--to <dir>] [--force]` | Write a purchased pack into `<dir>` (default `~/brain`) as Markdown with front matter, keeping `[[wikilinks]]`. It stops on an existing file unless `--force` is given, and prints the `gbrain import` command to run next. It never writes into GBrain itself. |
| `npx -y @takeokunn/gbrainx cache clear` | Delete `~/.gbrainx/cache`. |

`import` reads the store, so start the app and buy the pack first. Imported pages carry `source: gbrainx` and are left out when you compile your own packs.

## Data

- `~/.gbrainx/store.json` holds pages, packs, wallet and purchases. `GBRAINX_STORE_DIR` selects another folder.
- `~/.gbrainx/cache/` holds content the MCP server has loaded.

## Limits

- The app listens on `127.0.0.1:4747` only.
- Purchases move a balance inside the local store; no real payment is made. A purchase is refused when the match score is below 0.5, or when it exceeds the per-purchase cap, the session cap or the balance.
- The `/api/claude/*` gate endpoints send page text to the model. By default they run `claude -p` and require a logged-in Claude Code; `GBRAINX_CLAUDE_EXECUTABLE` selects its executable. Set `GBRAINX_LLM=codex` to use a logged-in Codex CLI instead. `GBRAINX_CODEX_EXECUTABLE` selects its executable and `GBRAINX_CODEX_MODEL` optionally selects its model. GbrainX does not read the Codex token.
- The Codex backend runs in a read-only sandbox, but it can still read files. Do not use it with untrusted input.
- The `/app` screen keeps its data in browser storage. It does not call those endpoints or share data with the local store.

## Links

[Source and issues](https://github.com/takeokunn/gbrainx) · [MCP server](https://www.npmjs.com/package/@takeokunn/gbrainx-mcp) · MIT
