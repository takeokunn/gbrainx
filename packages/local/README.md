# @takeokunn/gbrainx

The local app and command line for GbrainX, a marketplace for verified, secret-scrubbed [GBrain](https://github.com/garrytan/gbrain) memory packs. Run it on your machine to turn exported GBrain pages into knowledge packs, to serve packs to Claude Code through [`@takeokunn/gbrainx-mcp`](https://www.npmjs.com/package/@takeokunn/gbrainx-mcp), and to import purchased packs back into a GBrain folder.

## What it does

- Serves the app and its local API on `127.0.0.1:4747`. The API offers search, buy and load for packs, and four compile gates: pruning (classify), secret scrubbing, distillation and evaluation.
- Seeds its store from a folder of exported Markdown pages when you pass one on first start.
- Imports a purchased pack into a folder as Markdown files with front matter, keeping `[[wikilinks]]`.

## Quick start

Requires Node.js 22.13 or later.

```sh
npx -y @takeokunn/gbrainx [brain-directory]
```

Open <http://127.0.0.1:4747/app> in your browser. The optional `brain-directory` is a folder of Markdown pages, for example from `gbrain export --dir ./my-brain-export`. It only seeds a store that does not exist yet.

To let Claude Code search, buy and load packs from the running app, register the MCP server:

```sh
claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
```

The MCP server offers `gbrainx.search`, `gbrainx.buy` and `gbrainx.load`. Keep the local app running while you use it.

## Commands

| Command | What it does |
| --- | --- |
| `npx -y @takeokunn/gbrainx [brain-directory]` | Start the local app on `127.0.0.1:4747`. |
| `npx -y @takeokunn/gbrainx import <packId> [--to <dir>] [--force]` | Write a purchased pack into `<dir>` (default `~/brain`). It stops when a file already exists; `--force` overwrites. It prints the `gbrain import` command to run next and never writes into GBrain itself. |
| `npx -y @takeokunn/gbrainx cache clear` | Delete `~/.gbrainx/cache`, where the MCP server saves loaded pack content. |

`import` reads the store, so start the app and buy the pack first. Imported pages carry `source: gbrainx` and are left out when you compile your own packs.

## Where data lives

- `~/.gbrainx/store.json` holds the pages, packs, wallet and purchases. Set `GBRAINX_STORE_DIR` to use another folder.
- `~/.gbrainx/cache/` holds content the MCP server has loaded.
- Pack content is not sent anywhere unless you use the model-assisted gates (see Limits).

## Limits

- The app listens on `127.0.0.1` only, on port 4747.
- Purchases move a balance inside the local store. No real payment is made. A purchase is refused when the match score is below 0.5, or when it exceeds the per-purchase or session cap, or the balance.
- The model-assisted gate endpoints (`/api/claude/*`) run `claude -p`, so they need Claude Code installed and logged in, and they send page text to the model. `GBRAINX_CLAUDE_EXECUTABLE` selects a different executable.
- The `/app` screen keeps its packs and purchases in browser storage. It does not call the model-assisted gates or share data with the local store.

## Links

- Source and issues: <https://github.com/takeokunn/gbrainx>
- MCP server: <https://www.npmjs.com/package/@takeokunn/gbrainx-mcp>

## License

MIT
