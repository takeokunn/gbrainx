# Human-in-the-loop の管理方法

記号: [確認済] ファイルやこの Mac で実際に確かめた、[推測] 根拠からの推論、[未確認] 確かめていない。
参考にした repo: isucon-catalog（https://github.com/bashauma-isucon/isucon-catalog 。ローカルの checkout を読んだ）。

## 結論

- 人が決めるのは 5 地点だけにする。要件（G1）、仕様の差分（G2）、隠しシナリオ（G3）、デモの凍結（G4）、デプロイと push（G5）。設計と実装は AI に任せ、品質は隠しシナリオの合格数で測る [推測]
- AI はチャットで質問しない。迷ったら `starter/factory/DECISIONS.md` に推奨の選択肢を既定値として 1 行書き、その既定値で作業を続ける。人は空いたときに `/decide` で答える
- AI が止まるのは、5 つのゲート、hooks に止められたとき、検証が 3 周続けて通らなかったときだけ。止まったことは `DECISIONS.md` の `Stops` に残す
- 強制は設定とスクリプトに置く。隠しシナリオは権限の `deny` と `guard.sh` の両方で守り、工場の builder は `FACTORY_ROLE=builder` で `app/` 以外を編集できない
- 時刻で区切る。16:00 に工場が 1 周しなければ範囲を削る。18:30 以降は機能を足さない

## 参考 repo の設計

isucon-catalog は ISUCON を Claude Code と Codex で解くための Claude Code plugin。`scripts/bootstrap.sh` が大会用 repo に `.claude/`（commands、skills、`settings.json`）と `CLAUDE.md` を写す [確認済: `README.md`]。人の介入は次のように設計されている。

| 項目 | isucon-catalog の決め方 | 出典（isucon-catalog 内） |
|---|---|---|
| 人を待つ地点 | ポータルのベンチ結果の返信と、共有鍵の passphrase の 2 つだけ。ほかは規則で決める | `skills/isucon-bench-loop/SKILL.md` の「速度規則」 |
| 質問 | しない。曖昧なら安全側を選び、理由を `plan.md` に書いて続ける | 同上、`templates/CLAUDE.md` |
| 止まった記録 | 許可のプロンプト、質問、エラー、待ちをすべて `plan.md` の `Stops` に書く | `templates/plan.md`、同 SKILL.md の「イベント記録」 |
| 並列 | 主のループは lead 1 つ。agent は候補 1 件の実装、別の agent による検証、構造の書き換え 1 件だけ。jj workspace と許可パスを分ける | `skills/isucon-core/SKILL.md` の「agentの使いどころ」 |
| 報告の扱い | lead は agent の報告ではなく、diff、build、検証結果で採否を決める | 同上、`commands/isucon-worker.md` |
| 時刻 | `structural_freeze_at` などの時刻ゲートを過ぎた作業は始めない | `commands/isucon-worker.md` |
| 正しさ | 正しさゲートに落ちた変更は、スコアに関係なく採用しない | `templates/CLAUDE.md` |
| 権限 | main への push、force push、`gh pr merge`、repo の削除、ベンチマーカーの読み取りを `deny` にする | `templates/settings.json` |
| 強制の置き場所 | 手順は skill に、強制はスクリプトに置く。役割ごとに触れる host をスクリプトが拒否する | `skills/isucon-core/SKILL.md` |
| 人の候補 | 人が別の session で作った候補は、キューの先頭に並べて lead が必ず先に取る | `skills/isucon-bench-loop/SKILL.md` |
| 限界の明記 | 権限の拒否は Bash などで迂回できるので確実な境界ではない、と README に書いている | `README.md` |

### c0mpiled15 に移植した点と変えた点

| 点 | 扱い | 理由 |
|---|---|---|
| 質問せず、前提を書いて続ける | 移植。書き先を `DECISIONS.md` にした | 7 時間しかなく、人の返事を待つ時間が最大の損失になる [推測] |
| `Stops` の記録 | 移植 | 振り返りと、動画で「人が介入した回数」を数字で示すのに使える [推測] |
| lead 1 つと短命な agent、許可パスを分ける | 移植 | 4 人と複数の agent が同じ repo を触るため |
| 実装と別の agent による検証 | 移植。`.claude/agents/verifier.md` | 生成と別の検証で品質を示す点が、審査員 Sean Grove の発言と StrongDM の考え方に合う [確認済: `00-READ-FIRST.md`] |
| 時刻ゲート | 移植。16:00、17:30、18:30、19:30 | `00-READ-FIRST.md` のタイムラインに合わせた |
| `deny` と hooks による強制 | 移植。対象をベンチマーカーから隠しシナリオに替えた | 守るものが「答え」である点は同じ |
| 人を待つ地点 | 変更。2 つから 5 つにした | ISUCON はスコアが唯一の目的だが、今回は要件とデモの見せ方を人が決める必要がある |
| 承認の形 | 変更。返事がなければ既定値を採る受信箱（decision inbox）にした | 審査員 Sean Grove の Linzumi が使う形で、ゲートを工場の特徴として見せられる [確認済: `03-theme-tech.md`] |
| skills、スクリプト群、knowledge のカタログ | 移植しない | ISUCON 向けの知識で、今回は題材が当日決まる |
| plugin として配る仕組み、Codex 用の読み替え | 移植しない | 1 回きりのハッカソンで、配る先がない |
| 許可リストの広さ | 変更。100 項目以上から 25 項目ほどに絞った | 工場の builder は `npm` と検証だけ使えればよい |

## 人が決めることと AI に任せること

| 事項 | 決める人 | 理由 |
|---|---|---|
| RFS、利用者、課題の一文（G1） | チーム全員 | 審査で最初に見られ、あとから変えると全部やり直しになる |
| 仕様の差分（G2） | 工場担当 | 工場の入力で、ここを間違えると正しく作られた誤ったものができる |
| 隠しシナリオの中身（G3） | 工場担当 | 合否の基準そのもの。AI が書くと自分の答えに合わせてしまう |
| デモで見せる内容と凍結（G4） | 発表担当 | 90 秒で何を見せるかは審査の結果を左右する |
| デプロイと push（G5） | 工場担当 | 外に出る操作で、取り消しにくい |
| 設計、ライブラリの選択、コード、テスト、修正 | AI | 隠しシナリオと verifier で確かめられる |
| README の下書き、台本の下書き、数字の集計 | AI（人が G4 で確認） | 下書きは速く、最後は発表担当が読む |

## 承認ゲート

| ゲート | 時刻 | 何を承認するか | 承認の形 | 強制の仕組み |
|---|---|---|---|---|
| G1 要件 | 12:30 | `spec/SPEC.md` の先頭（利用者と課題） | チームで口頭で決め、工場担当が書く | `/spec` は G1 と食い違う変更をせず、`DECISIONS.md` に回す |
| G2 仕様の差分 | 工場を回すたび | `spec/SPEC.md` の差分 | `factory/run.sh` が差分を表示して `y` を待つ | `run.sh` の承認処理。`APPROVE=0` はリハーサルだけで使う |
| G3 隠しシナリオ | 12:30–14:30 に作成、以後は工場担当だけが変える | `scenarios/*.sh` | 人がファイルを書く | `settings.json` の `deny` と `guard.sh` |
| G4 デモの凍結 | 18:30 | 動画で見せる流れと数字 | `DECISIONS.md` に発表担当が記録 | CLAUDE.md の規則だけ。機械的な強制はない |
| G5 デプロイと push | そのつど | 公開 URL の更新、GitHub への push | Claude Code の確認ダイアログ | `settings.json` の `ask`。builder は `guard.sh` で拒否 |

設計と実装にはゲートを置かない。置くと人が律速になり、工場の自動化も動画で伝わりにくくなる [推測]。

## 承認を求める形式

AI は `starter/factory/DECISIONS.md` の `Pending` に 1 行を足す。

| 列 | 中身 |
|---|---|
| id | `D1`、`D2` の連番 |
| 時刻 | 書いた時刻 |
| ゲート | G1〜G5、ゲート外なら `-` |
| 問い | 1 文の問い |
| 選択肢 | 2〜3 個。`A: …`、`B: …` のように記号を付ける |
| 既定値（推奨） | AI の推奨。期限を過ぎたらこれを採る |
| 期限 | 時刻。ゲート外の問いは書いてから 30 分 [推測]。G2 と G5 の行には期限を書かない |

人は `/decide` で一覧を見て、`/decide D3 B` のように答える。答えは `Decided` に移る。期限を過ぎて答えのない行は `Pending` に残り、既定値で決まったものとして扱う。

G2 と G5 だけは既定値で進めない。G2 の行は知らせで、承認は `run.sh` での `y` の入力で行う。G5 は Claude Code の確認ダイアログで承認する。

## AI が止まる条件

1. G2 と G5 に着いたとき（人の操作を待つ）
2. hooks に止められたとき。別の書き方で同じ操作を試さず、`Stops` に書いて計画を変える
3. 隠しシナリオの検証が 3 周続けて通らなかったとき（`run.sh` の `MAX_ROUNDS`）。人が仕様かシナリオを見直す
4. 1 段階の費用が `BUDGET_USD`（既定 $2）を超えたとき。`claude -p` の `--max-budget-usd` が止める
5. 18:30 を過ぎて、機能を足す変更を始めようとしたとき


## 並列エージェントの扱い

- lead は 1 つ。工場担当の対話セッションが lead になり、統合と採否を決める
- 並列で動かす agent はそれぞれ jj workspace を分け、触るパスを重ねない（例: `app/api/` と `app/ui/`）
- 実装した agent とは別に `verifier` を立て、実際の diff を確かめさせる。verifier は編集しない
- verifier は lead が手で呼ぶ。`run.sh` の review の段階とは別に動かす
- lead は agent の報告を信じず、`factory/verify.sh` の合格数と diff で採否を決める
- 工場の `run.sh` は直列で回す。並列にすると、どの変更でシナリオが通ったか分からなくなる [推測]

## 時間切れへの対処

| 時刻 | 状態の確認 | 間に合わないときの対処 |
|---|---|---|
| 16:00 | 工場が 1 周したか（仕様 → 生成 → 検証 → デプロイ） | デプロイを外し、手元の URL で見せる。プロダクトの機能を 1 つに絞る |
| 17:30 | 台本と数字の根拠がそろったか | 発表担当が `/status` のシナリオ合格数と、`DECISIONS.md` の `Decided` と `Stops` の行数（人が介入した回数）で台本を確定する |
| 18:30 | 機能の凍結 | 以後は README、動画、`DECISIONS.md` だけを触る |
| 19:30 | 提出 | `/submit-check` の失敗を先に直し、すぐ出す |

期限を過ぎた `Pending` は既定値で決まったものとして扱う。人の返事を待って止まる時間を作らない。

## 権限と hooks

`starter/.claude/settings.json` の考え方。

- `allow`: 読み取り、編集、`npm`、`node`、`jq`、`date`、`factory/verify.sh`、jj と git の読み取り
- `ask`: `jj git push`、`git push`、Vercel の操作、`factory/deploy.sh`、`gh repo edit`
- `deny`: `scenarios/` の読み書き、`.env` の読み取り、force push、`gh repo delete`、`gh pr merge`、`rm -rf`

hooks は 2 つ。

- `guard.sh`（PreToolUse）: `scenarios` を含む呼び出しを止める。`factory/verify.sh` を含む呼び出しだけは通す。`FACTORY_ROLE=builder` のときは、`app/` の外への編集と push とデプロイを止める
- `log-edit.sh`（PostToolUse）: 編集のたびに `factory/log.jsonl` に 1 行を足す。動画で工場のログを流すのに使う

`guard.sh` は見本の入力を 9 通り渡して、期待どおりに止めるか通すかを確かめた [確認済: 2026-12-05、この Mac]。ただし Claude Code に組み込んだ状態で止まるかは確かめられなかった。入れ子で起動した `claude -p` が未ログインで止まったため [確認済]。

穴は 2 つ残る [推測]。`factory/verify.sh` と読み取りを 1 つの Bash にまとめると止められない。`Grep` を path なしで repo 全体に使うと、シナリオの中身が結果に出うる。isucon-catalog と同じく、拒否は確実な境界ではない前提で使う。

## チームでの役割

| 役割 | 担当する作業 | 承認するゲート |
|---|---|---|
| 工場担当（lead） | `run.sh` を回す、隠しシナリオを書く、統合 | G2、G3、G5 |
| プロダクト担当 | `app/` の画面と体験、並列 agent の 1 本を持つ | なし（G1 に参加） |
| 発表担当 | 台本、動画、README、審査員への質問 | G4 |
| 4 人目がいれば | 2 本目の並列 agent か、題材の資料集め | なし |

2 人チームなら、工場担当がプロダクトも持ち、発表担当が G4 と動画を持つ。

## 当日の運用手順

1. 12:00 各自が repo を clone し、`starter/` で `claude` を対話モードで起動して信頼の確認を承認する。承認するまで `claude -p` は許可リストを無視する [確認済: この Mac での警告]。信頼の確認はマシンごとに要る [推測]
2. 12:00 `/permissions` を開き、`deny` に `scenarios` が並んでいることを確かめる
3. 12:30 G1 を決め、工場担当が `spec/SPEC.md` の先頭に書く
4. 12:30–14:30 工場担当が `scenarios/01-example.sh` を置き換え、隠しシナリオを合わせて 10 件ほど書く。Claude Code からは `scenarios/` に触れないので、エディタで直接書く。AI には書かせない
5. 14:30 以降、変更は `/spec <内容>` で仕様の差分にする。工場担当が `bash factory/run.sh` を実行し、表示された差分を見て `y` を入力する
6. 毎時 `/status` で合格数、`Pending`、次の時刻ゲートを見る。`/decide` で溜まった問いに答える
7. 16:00 工場が 1 周していなければ、上の表のとおり範囲を削る
8. 18:30 G4。発表担当が見せる流れを `DECISIONS.md` の `Decided` にゲート G4 の行として記録し、機能を凍結する
9. 19:15 `/submit-check` を実行し、失敗を直す
10. 19:30 提出する

## 確かめられなかったこと

- hooks と `deny` が `claude -p` の中で実際に呼び出しを止めるか
- `Read(./scenarios/**)` のパスの書き方が意図どおりに解釈されるか
- hooks のコマンドに渡る環境変数（`FACTORY_ROLE` と `CLAUDE_PROJECT_DIR`）が想定どおりか
- `run.sh` の工場の一周（最後まで走らせたことがない）
