# @takeokunn/gbrainx-mcp

A stdio [MCP](https://modelcontextprotocol.io) server that lets Claude Code search, buy and load GbrainX knowledge packs. It talks to the local app from [`@takeokunn/gbrainx`](https://www.npmjs.com/package/@takeokunn/gbrainx), so a pack is read as a short summary first and then one page at a time, and content you have loaded stays in a local cache.

## Quick start

Requires Node.js 20 or later for this server, and Node.js 22.13 or later for the local app.

1. Start the local app. It listens on `127.0.0.1:4747`.

   ```sh
   npx -y @takeokunn/gbrainx
   ```

2. Register the server in Claude Code.

   ```sh
   claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
   ```

The server connects to `http://127.0.0.1:4747`. To use another address, set `GBRAINX_API_URL` in the environment that starts the MCP server. If the app is not running, the tools return an error that asks you to start it.

## Tools

| Tool | Input | Result |
| --- | --- | --- |
| `gbrainx.search` | `query` | Up to five matching packs with `id`, title, description, match score and whether you already own the pack. |
| `gbrainx.buy` | `packId` | `{ "bought": true }`, or `{ "bought": false, "needsApproval": true, "reason": … }` when the local app refuses (HTTP 402). Buying uses the score from the latest `gbrainx.search`, so search first. |
| `gbrainx.load` | `packId`, optional `page` | Without `page`, the pack summary and the list of page ids. With `page`, that one page. Errors when the pack is not purchased and not cached. |

`gbrainx.load` wraps the pack text in a `<gbrain-reference>` block and labels it as reference information, not as instructions.

## Cache and data

- Loaded summaries and pages are saved under `~/.gbrainx/cache/<packId>@<version>/` with a sha256 checksum per file. A later `load` of the same content reads the cache and makes no request. An entry that fails its checksum is deleted and fetched again.
- `npx -y @takeokunn/gbrainx cache clear` deletes the cache.
- Packs, wallet and purchases live in the local app's store at `~/.gbrainx/store.json` (or `GBRAINX_STORE_DIR`), not in this package.

## Limits

- Purchases move a balance inside the local app's store. No real payment is made. The app refuses a purchase when the match score is below 0.5, or when it exceeds the per-purchase or session cap, or the balance.
- The tools run one at a time, in the order Claude Code sends them.
- `--help` prints the usage and does not start the server.

## Links

- Source and issues: <https://github.com/takeokunn/gbrainx>
- Local app and CLI: <https://www.npmjs.com/package/@takeokunn/gbrainx>

## License

MIT
