# @takeokunn/gbrainx-mcp

A stdio [MCP](https://modelcontextprotocol.io) server that lets Claude Code search, buy and load GbrainX knowledge packs from the local app in [`@takeokunn/gbrainx`](https://www.npmjs.com/package/@takeokunn/gbrainx). A pack is read as a short summary first and then one page at a time, and loaded content stays in a local cache.

## Quick start

This server needs Node.js 20 or later; the local app needs 22.13 or later.

```sh
npx -y @takeokunn/gbrainx
claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
```

The first command starts the local app on `127.0.0.1:4747`; keep it running. The server connects there by default. Set `GBRAINX_API_URL` in the environment that starts the MCP server to use another address. If the app is not running, the tools return an error that asks you to start it.

## Tools

| Tool | Input | Result |
| --- | --- | --- |
| `gbrainx.search` | `query` | Up to five packs with `id`, title, description, match score and whether you own the pack. An unowned pack with a score of at least 0.5 carries a `nextStep` that tells Claude Code to buy it. |
| `gbrainx.buy` | `packId` | `{ "bought": true }`, or `{ "bought": false, "needsApproval": true, "reason": … }` when the app refuses (HTTP 402). It uses the score from the latest search, so search first. |
| `gbrainx.load` | `packId`, optional `page` | The pack summary and its page ids, or one page when `page` is given. Errors when the pack is neither purchased nor cached. |

`gbrainx.load` wraps the text in a `<gbrain-reference>` block and labels it as reference information, not instructions.

## Cache and data

- Loaded content is saved in `~/.gbrainx/cache/<packId>@<version>/` with a sha256 checksum per file. A repeated `load` reads the cache and makes no request. An entry that fails its checksum is deleted and fetched again.
- `npx -y @takeokunn/gbrainx cache clear` deletes the cache.
- Packs, wallet and purchases live in the local app's store (`~/.gbrainx/store.json`, or `GBRAINX_STORE_DIR`), not in this package.

## Limits

- Purchases move a balance inside the local store; no real payment is made. The app refuses a purchase when the match score is below 0.5, or when it exceeds the per-purchase cap, the session cap or the balance.

## Links

[Source and issues](https://github.com/takeokunn/gbrainx) · [Local app and CLI](https://www.npmjs.com/package/@takeokunn/gbrainx) · MIT
