# Claude Code セッション中継

Node.js 18 以降が必要です。Claude Code を起動するプロジェクトに `relay/hook.mjs` と `mcp/scrub.mjs` を同じ相対配置でコピーし、`.claude/settings.json` に次の設定を追加します。

gbrainx MCP サーバーも Claude Code に登録してください。公開パッケージを使う場合のコマンドは `claude mcp add gbrainx -- npx -y gbrainx-mcp` です。

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Bash|mcp__gbrainx__mount",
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

プロジェクトの `CLAUDE.md` に次のルールを書きます。

- 同じエラーで 2回失敗したら gbrainx.search を呼ぶ
- 候補があれば simulate し、予測 0.8 以上かつ予算内なら buy → mount
- 装着した内容を出典として明記してから修正する

`GBRAINX_API_URL` は接続先のベース URL で、省略時は `https://c0mpiled15-dev.bararararatty.workers.dev` です。Claude Code を起動するシェルで `GBRAINX_SESSION_ID` を設定し、MCP とフックに同じ ID を渡してください。画面でも同じ ID を使います。ID は英数字、`_`、`-` の 1〜128 文字です。省略した場合、フックは入力の `session_id` を使い、MCP は別の ID を生成します。

環境変数は Claude Code を起動する前に、そのシェルで設定してください。

Bash の `PostToolUseFailure` 入力から失敗と中断を読み取ります。失敗時は `attempt`、同じエラーが連続した 2回目以降は追加で `loop` を送ります。`mcp__gbrainx__mount` の成功後、最初の Bash 成功時に成功の `attempt` と `solved` を送ります。試行回数、直前のエラーのハッシュ、mount 状態はシステムの一時ディレクトリにセッション ID ごとに保存します。デモを最初からやり直すときは新しいセッション ID を使ってください。

エラー署名は失敗イベントの `error` から、`error`、`fatal`、`cannot find`、`undefined reference`、`not found`、`failed` を含む最初の行を選びます。該当行がなければ終了コードの行を除く最初の非空行を使います。複数行の診断や表記の異なる同一エラーはまとめられません。送信前に秘密除去を行います。診断が UTF-8 で 8 KiB を超える場合、本文全体を伏せます。

通信や入力の処理が失敗した場合は標準エラーに 1行を出し、フックは終了コード 0 で終了します。送信失敗の再試行はありません。同じセッションのフックは最大 3 秒間、先行処理の終了を待ちます。処理中にプロセスが強制終了するとロックが残り、以後の送信は失敗します。その場合は新しいセッション ID を使ってください。

## 動作確認

アプリのリポジトリのルートで `pnpm dev` を実行してローカル API を起動し、別のターミナルで次を実行します。公開環境を使う場合は `GBRAINX_API_URL` をそのベース URL に変更します。

```sh
export GBRAINX_API_URL=http://localhost:5173
export GBRAINX_SESSION_ID=relay-test
curl -X POST "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"type":"attempt","n":1,"ok":false,"message":"ld: cannot find -lssl","at":"2026-01-01T00:00:00.000Z"}'
curl -N "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events"
```

POST が `{ "ok": true, "seq": 1 }` を返し、GET の SSE に投稿した `attempt` が表示されます。GET は購読を続けるので、確認後に Ctrl-C で終了します。同じ ID の既存イベントがある場合、`seq` は 1 以外になります。

フック自体の送信は、SSE の購読中に別のターミナルで、フックをコピーしたプロジェクトのルートから次を実行して確認できます。`GBRAINX_API_URL` と `GBRAINX_SESSION_ID` は先ほどと同じ値を設定してください。

```sh
printf '%s\n' '{"hook_event_name":"PostToolUseFailure","tool_name":"Bash","error":"Exit code 1\nld: cannot find -lssl"}' | node relay/hook.mjs
```

SSE に失敗の `attempt` が届きます。Claude Code からの実行は、同じ環境変数を設定したシェルで Claude Code を起動し、失敗する Bash コマンドを実行して確認します。
