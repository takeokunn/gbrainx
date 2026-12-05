# gbrainx MCP

Node.js 20 以上と pnpm が必要です。このリポジトリで依存をインストールし、アプリをビルドしてローカル版を起動します。

```sh
pnpm --dir packages/mcp install --frozen-lockfile
pnpm build
node packages/local/bin/gbrainx.mjs
```

Claude Code に登録するときは、`<repo>` をこのリポジトリのパスに置き換えてください。

```sh
claude mcp add gbrainx -- node <repo>/packages/mcp/bin.js
```

MCP サーバーは既定で `http://127.0.0.1:4747` のローカル API に接続します。別の接続先を使う場合は、Claude Code を起動する環境に `GBRAINX_API_URL` を設定します。

`gbrainx.search` でパックを検索し、`gbrainx.buy` で購入してから `gbrainx.load` で本文を読み込みます。検索の一致度が 0.5 未満の場合は購入しません。購入上限の判定はローカル API が行います。

このパッケージは npm には公開していません。検証は `pnpm --dir packages/mcp test` で実行します。
