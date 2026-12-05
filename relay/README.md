# Claude Code セッション中継

Node.js 18 以降が必要です。Claude Code を起動するプロジェクトの `.claude/settings.json` に次の設定を追加します。`relay/hook.mjs` はこのリポジトリからプロジェクトへコピーするか、コマンドを実際の配置先に合わせて変更してください。

gbrainx MCP サーバーも Claude Code に登録してください。公開パッケージを使う場合のコマンドは `claude mcp add gbrainx -- npx -y gbrainx-mcp` です。

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Bash|mcp__gbrainx__mount",
        "hooks": [{ "type": "command", "command": "node relay/hook.mjs" }]
      }
    ]
  }
}
```

プロジェクトの `CLAUDE.md` に次のルールを書きます。

- 同じエラーで 2回失敗したら gbrainx.search を呼ぶ
- 候補があれば simulate し、予測 0.8 以上かつ予算内なら buy → mount
- 装着した内容を出典として明記してから修正する

`GBRAINX_API_URL` は接続先のベース URL で、省略時は `https://c0mpiled15-dev.bararararatty.workers.dev` です。`GBRAINX_SESSION_ID` を指定するとそのセッションに送信し、省略時はフック入力の `session_id` を使います。MCP 側と画面でも同じセッション ID を使ってください。ID は英数字、`_`、`-` の 1〜128 文字です。

環境変数は Claude Code を起動する前に、そのシェルで設定してください。

Bash の `PostToolUse` 入力から `tool_response.exit_code`、または出力中の `Exit code N` を読み取ります。失敗時は `attempt`、同じエラーが連続した 2回目以降は追加で `loop` を送ります。`mcp__gbrainx__mount` の成功後、次の Bash 成功時に成功の `attempt` と `solved` を送ります。試行回数と直前のエラー、mount 状態はシステムの一時ディレクトリにセッション ID ごとに保存します。デモを最初からやり直すときは新しいセッション ID を使ってください。

エラー署名は標準エラー、標準出力の順に走査し、`error`、`fatal`、`cannot find`、`undefined reference`、`not found`、`failed` を含む最初の行を選びます。該当行がなければ終了コードの行を除く最初の非空行を使います。この単純な規則は複数行の診断や表記の異なる同一エラーをまとめられません。選んだ行は API に送られるため、出力に秘密や個人情報が含まれない環境で使ってください。終了コードが出力にもフィールドにもない場合は成功と扱います。

通信や入力の処理が失敗した場合は標準エラーに 1行を出し、フックは終了コード 0 で終了します。送信失敗の再試行はありません。

## 動作確認

リポジトリで `pnpm dev` を実行してローカル API を起動し、別のターミナルで次を実行します。公開環境を使う場合は `GBRAINX_API_URL` をそのベース URL に変更します。

```sh
export GBRAINX_API_URL=http://localhost:5173
export GBRAINX_SESSION_ID=relay-test
curl -X POST "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"type":"attempt","n":1,"ok":false,"message":"ld: cannot find -lssl","at":"2026-01-01T00:00:00.000Z"}'
curl -N "$GBRAINX_API_URL/api/sessions/$GBRAINX_SESSION_ID/events"
```

POST が `{ "ok": true, "seq": 1 }` を返し、GET の SSE に投稿した `attempt` が表示されます。GET は購読を続けるので、確認後に Ctrl-C で終了します。同じ ID の既存イベントがある場合、`seq` は 1 以外になります。

フック自体の送信は、SSE の購読中に別のターミナルで次を実行して確認できます。`GBRAINX_API_URL` と `GBRAINX_SESSION_ID` は先ほどと同じ値を設定してください。

```sh
printf '%s\n' '{"hook_event_name":"PostToolUse","tool_name":"Bash","tool_response":{"exit_code":1,"stderr":"ld: cannot find -lssl"}}' | node relay/hook.mjs
```

SSE に失敗の `attempt` が届きます。Claude Code からの実行は、同じ環境変数を設定したシェルで Claude Code を起動し、失敗する Bash コマンドを実行して確認します。
