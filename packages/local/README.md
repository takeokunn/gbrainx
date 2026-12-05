# @takeokunn/gbrainx

GbrainX runs a local app for searching and using knowledge packs. It can import purchased packs into a GBrain folder.

## Start

Requires Node.js 22 or later. Run:

```sh
npx @takeokunn/gbrainx
```

Open <http://127.0.0.1:4747> in your browser.

## Import a purchased pack

First start the local app to initialize its store and purchase a pack. Replace `example-pack` with the purchased pack ID.

```sh
npx @takeokunn/gbrainx import example-pack --to ~/brain
```

The destination defaults to `~/brain` when `--to` is omitted. Import stops if a file would conflict with an existing file. Add `--force` to overwrite conflicting files.

## Clear the cache

The MCP server caches loaded pack content under `~/.gbrainx/cache/`. To clear it, run:

```sh
npx @takeokunn/gbrainx cache clear
```

## MCP server

The separate `@takeokunn/gbrainx-mcp` package connects an MCP client to the local app. Start the local app before using the MCP server.

## License

MIT
