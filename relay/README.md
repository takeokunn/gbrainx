# Claude Code セッション中継

`relay/hook.mjs` は、Claude Code の Bash の失敗と `mcp__gbrainx__load` の成功を、秘密除去してからセッションのイベントとして送るフックです。Node.js 18 以降が必要です。

## 設定

Claude Code を起動するプロジェクトに `relay/hook.mjs` と `mcp/scrub.mjs` を同じ相対配置でコピーし、`.claude/settings.json` に次を追加します。

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Bash|mcp__gbrainx__load",
        "hooks": [{ "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/relay/hook.mjs\"" }]
      }
    ],
    "PostToolUseFailure": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/relay/hook.mjs\"" }]
      }
    ]
  }
}
```

このリポジトリのルートで、MCP サーバーを登録します。

```sh
claude mcp add gbrainx -- node "$PWD/mcp/bin.js"
```

プロジェクトの `CLAUDE.md` には次のルールを書きます。

- 同じエラーで 2回失敗したら `gbrainx.search` を呼ぶ
- 候補があれば simulate し、予測 0.8 以上かつ予算内なら buy → load
- 読み込んだ内容を出典として明記してから修正する

## 環境変数

Claude Code を起動する前に、そのシェルで設定します。

- `GBRAINX_API_URL`: 接続先のベース URL。省略時は `https://c0mpiled15-dev.bararararatty.workers.dev`。
- `GBRAINX_SESSION_ID`: MCP とフックと画面で共有する ID。英数字、`_`、`-` の 1〜128 文字。省略すると、フックは入力の `session_id` を使い、MCP は別の ID を生成します。

## 送るイベント

- Bash が失敗すると `attempt` を送ります。同じエラーが連続した 2回目以降は `loop` も送ります。
- `mcp__gbrainx__load` の成功後、最初に Bash が成功したときに、成功の `attempt` と `solved` を送ります。

試行回数、直前のエラーのハッシュ、load の状態は、一時ディレクトリにセッション ID ごとに保存します。デモをやり直すときは新しいセッション ID を使います。

## 制限

- エラー署名は、失敗イベントの `error` のうち `error`、`fatal`、`cannot find`、`undefined reference`、`not found`、`failed` を含む最初の行です。なければ、終了コードの行を除く最初の非空行を使います。複数行の診断や表記の異なる同一エラーはまとめられません。
- 診断が UTF-8 で 8 KiB を超えると、本文全体を伏せます。
- 通信や入力の処理に失敗すると、標準エラーに 1行を出して終了コード 0 で終わります。再送はしません。
- 同じセッションのフックは、先行処理の終了を最大 3秒待ちます。処理中に強制終了されるとロックが残り、以後の送信が失敗するので、新しいセッション ID を使います。

## 動作確認

`pnpm dev` でローカル API を起動し、別のターミナルで次を実行します。公開環境では `GBRAINX_API_URL` をそのベース URL にします。

```sh
export GBRAINX_API_URL=http://localhost:5173
export GBRAINX_SESSION_ID=relay-test
curl -X POST "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"type":"attempt","n":1,"ok":false,"message":"ld: cannot find -lssl","at":"2026-01-01T00:00:00.000Z"}'
curl -N "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events"
```

POST が `{ "ok": true, "seq": 1 }` を返し、GET の SSE に `attempt` が出れば成功です。GET は購読を続けるので Ctrl-C で終了します。同じ ID の既存イベントがあると `seq` は 1 以外です。

フックは、SSE の購読中に、フックをコピーしたプロジェクトのルートで次を実行して確かめます。

```sh
printf '%s\n' '{"hook_event_name":"PostToolUseFailure","tool_name":"Bash","error":"Exit code 1\nld: cannot find -lssl"}' | node relay/hook.mjs
```

SSE に失敗の `attempt` が届きます。
