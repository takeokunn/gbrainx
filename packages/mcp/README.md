# @takeokunn/gbrainx-mcp

GbrainX のローカル API を MCP クライアントから使うためのサーバーです。Node.js 20 以上が必要です。先に Node.js 22 以上でローカル版を起動してください。

```sh
npx @takeokunn/gbrainx
```

Claude Code に登録します。

```sh
claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp
```

既定では `http://127.0.0.1:4747` に接続します。接続先を変える場合は、MCP サーバーを起動する環境に `GBRAINX_API_URL` を設定してください。

## ツール

- `gbrainx.search` はパックを検索し、一致度と購入済みかどうかを返します。
- `gbrainx.buy` は直前の検索結果を使って購入します。ローカル API が購入を拒否し HTTP 402 を返した場合、結果は `bought: false` と `needsApproval: true` になります。
- `gbrainx.load` は購入済みパックの要約を返します。`page` を指定すると、そのページだけを返します。キャッシュに内容がなく未購入の場合、ローカル API は HTTP 402 を返し、MCP ツールはエラーを返します。

読み込んだ内容は `~/.gbrainx/cache/` に保存されます。キャッシュは `npx @takeokunn/gbrainx cache clear` で消せます。

## License

MIT
