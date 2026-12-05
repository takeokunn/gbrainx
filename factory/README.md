# Software Factory

工場（factory）は仕様のファイルを 1 つ受け取り、検証済みでデプロイされたアプリを作る。人が決めるのは G1（アイデアの確定）と G2（公開）だけで、`app/` のコードを手で編集しない。

## スクリプト

| スクリプト | 役割 | 実行する人 |
| --- | --- | --- |
| `factory/run.sh` | 工場を 1 周回す。plan、build、verify（隠しシナリオ）を `claude -p` で回し、最後に `ship.sh` で push する。承認の入力はなく、review の段階もない | 人、agent |
| `factory/ship.sh [-m <msg> <paths>]` | 唯一の push の経路。fetch して origin/main に rebase（衝突で止まる）、diff を gitleaks で走査（入っていなければ止まる）、`app/` が変わっていれば typecheck と build、main に直接 push し、Actions の「Deploy Worker」を待って `deploy.dev_url` を smoke する。生の `jj git push` と `git push` は settings が拒否し、`guard.sh` も止める | 人、agent |
| `factory/rollback.sh <dev\|submission>` | wrangler で前のバージョンに戻して smoke する。`dev` は agent が実行できる。`submission` は settings の `ask` で人に確認する | 人、agent（`dev` のみ） |
| `factory/verify.sh <app> <scenarios>` | `app/` で `npm test` を実行し、続けて隠しシナリオをすべて実行して `scenarios: X/Y passed` を出す | 誰でも |
| `factory/adopt.sh <app> <label>` | `verify.sh` の合格数を `state.json` の最良と比べ、`adopt`、`keep`、`revert`、`error` を JSON で返す | agent |
| `factory/doctor.sh` | セッションの最初に、道具（gitleaks を含む）、設定、仕様、シナリオの数、デプロイと清書の準備を確かめる | agent |
| `factory/clock.sh` | `profile.json` の `times` から次の時刻ゲートを出す。`--past <gate>` で過ぎたかを返す | agent、`guard.sh` |
| `factory/event.sh <stage> <status> [detail]` | `factory/log.jsonl` に 1 行を足す | agent |

## ファイル

| ファイル | 中身 |
| --- | --- |
| `factory/profile.json` | イベント、時刻ゲート、提出の条件、チーム、プロダクト、デプロイのコマンド。`unset` と `unconfirmed` は人が埋める |
| `factory/state.json` | これまでの最良の合格数。`adopt.sh` だけが書く |
| `factory/DECISIONS.md` | 人への問いの受信箱（`Pending`、`Decided`、`Stops`） |
| `factory/plan.md` | lead の計画（`Queue`、`Runs`、`Assumptions`、`Held`） |
| `factory/log.jsonl` | 工場の記録。追跡しない。デモ動画で流す |

## `.claude/` の中身

規則は `CLAUDE.md`（skill の一覧もここ）、権限と hooks の登録は `.claude/settings.json`、止める条件は `.claude/hooks/guard.sh` にある。`.claude/hooks/log-edit.sh` は編集ごとに `factory/log.jsonl` へ 1 行を足す（デモで流す）。

## 最初に一度だけ

イベントの前（遅くとも 12:00）に、clone した人がそれぞれ repo の最上位で `claude` を対話モードで起動し、信頼の確認を承認する。承認するまで、`claude -p` は `allow` を無視する。マシンごとに要る。

```sh
claude    # 信頼の確認を承認したら、/permissions の deny に Read(./scenarios/**) などの scenarios の行があることを確かめる
bash factory/doctor.sh
```

## 実行

```sh
# 必要なもの: claude（Claude Code）、jq、node と npm、jj、gitleaks
bash factory/run.sh   # 既定は MAX_ROUNDS=3（検証の周の上限）、BUDGET_USD=2（1 段階の費用の上限）
tail -f factory/log.jsonl | jq -r '"\(.ts) \(.stage) \(.status)"'   # デモ動画で流すログ
```

## イベントの前に

1. 選んだ案で `spec/SPEC.md` を書く。
2. `scenarios/01-example.sh` を、builder が中身を見ずに通すべき端から端までの確認に置き換え、同じ形で 10 件ほどに増やす。Claude Code からは `scenarios/` に触れないので、エディタで直接書く。
3. `factory/profile.json` の `deploy.command` には、`app/DEPLOY.md` の手元からのデプロイ（`dev` 環境）を写してある。`app/DEPLOY.md` が変わったら合わせる。
4. 提出の準備は `.claude/skills/publish-submission/SKILL.md` の「事前の準備」に従う。

## 現状

- すべてのスクリプトで shellcheck が通る。
- `.claude/hooks/guard.sh` に見本の入力を 22 通り渡し、止めるか通すかが期待どおりになることを確かめた。
- `publish/` の書き出し、走査、push は手元に作った別の repo を公開先の代わりにして確かめた。本物の public repo には push していない。
- 本物の仕様で工場を最後まで回したことはない。
- `app/package.json` に `test` のスクリプトがまだないので、足すまでは `verify.sh` が単体テストの失敗を出す。最初の周で builder が足す。
- hooks と `deny` が `claude -p` の中で実際に呼び出しを止めるかは確かめていない。シナリオを隠したままこれらに頼る前に、一度回して確かめる。
