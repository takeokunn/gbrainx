# Software Factory の雛形

工場（factory）は仕様のファイルを 1 つ受け取り、検証済みでデプロイされたアプリを作る。人は仕様を承認し、`app/` のコードを手で編集しない。

```
spec/SPEC.md ──> approve ──> plan ──> build ──> verify ──> review ──> deploy
                                       ^          │
                                       └─ fails ──┘   (hidden scenarios feed back)
```

- `factory/run.sh` が工場を回す。最初に仕様の差分（git の外では仕様の全文）を表示し、`y` の入力を待つ。以後の段階はそれぞれ `claude -p` の呼び出しで、`FACTORY_ROLE=builder` を付けて repo の最上位で動かす。各段階は `factory/log.jsonl` に JSON を 1 行足す。
- `factory/verify.sh` は `app/` で `npm test` を実行し、続けて `scenarios/*.sh` をすべて実行する。シナリオは `app/` の外に置き、builder に渡す指示には含めない。
- `factory/deploy.sh` は任意。あって実行できれば、アプリのディレクトリを受け取り、公開 URL を出力する。
- `factory/DECISIONS.md` は人への問いの受信箱。AI はチャットで質問せず、ここに推奨の既定値を付けて 1 行書き、その既定値で作業を続ける。

## `.claude/` の中身

| パス | 役割 |
| --- | --- |
| `CLAUDE.md` | 人が決める 5 つのゲート（G1〜G5）、迷ったときの扱い、作業の規則 |
| `.claude/settings.json` | 権限の `allow`、`ask`、`deny` と hooks の登録 |
| `.claude/hooks/guard.sh` | `scenarios/` への接触を止める。`FACTORY_ROLE=builder` のときは `app/` の外への編集と push とデプロイも止める |
| `.claude/hooks/log-edit.sh` | 編集のたびに `factory/log.jsonl` に 1 行を足す |
| `.claude/commands/spec.md` | `/spec`: 変更を仕様の差分にし、G2 の承認待ちにして止まる |
| `.claude/commands/decide.md` | `/decide`: 承認待ちの一覧を出す。`/decide <id> <choice>` で答えを記録する |
| `.claude/commands/status.md` | `/status`: 工場の状態、合格数、承認待ち、次の時刻ゲートを 8 行以内で出す |
| `.claude/commands/submit-check.md` | `/submit-check`: 提出前の 5 項目を確かめる。何も直さない |
| `.claude/agents/verifier.md` | 実装とは別の agent が実際の diff を確かめ、結果を JSON で返す |

## 最初に一度だけ

clone した人がそれぞれ、このディレクトリで `claude` を対話モードで起動し、信頼の確認を承認する。承認するまで、`claude -p` は `.claude/settings.json` の `allow` を無視する。

```sh
cd starter
claude    # 信頼の確認を承認したら、/permissions で deny に scenarios が並ぶことを確かめる
```

## 実行

```sh
# 必要なもの: claude（Claude Code）、jq、node と npm
MAX_ROUNDS=3 BUDGET_USD=2 bash factory/run.sh
APPROVE=0 bash factory/run.sh   # リハーサル用。承認の入力を省く
tail -f factory/log.jsonl | jq -r '"\(.ts) \(.stage) \(.status)"'   # デモ動画で流すログ
```

## イベントの前に

1. 選んだ案で `spec/SPEC.md` を書く。
2. `scenarios/01-example.sh` を、builder が中身を見ずに通すべき端から端までの確認に置き換え、同じ形で 10 件ほどに増やす。Claude Code からは `scenarios/` に触れないので、エディタで直接書く。
3. `factory/deploy.sh` を足す（例: アプリのディレクトリで `npx vercel --prod --yes` を実行する）。
4. 提出するときは、この README に「Built before the event」と「Built today」の節を足す。

## 現状

- すべてのスクリプトで `bash -n` と shellcheck が通る。
- `.claude/hooks/guard.sh` に見本の入力を渡し、止めるか通すかが期待どおりになることを確かめた。
- 本物の仕様で工場を最後まで回したことはない。
- hooks と `deny` が `claude -p` の中で実際に呼び出しを止めるかは確かめていない。シナリオが隠れたままだと頼る前に、一度回して確かめる。
