---
name: demo-and-submit
description: 終盤の進め方。目安の時刻、数字の出所、90 秒の台本、README、提出前の確認項目を定める。動画はこのループでは作らない。/pitch、/status、/submit-check が読む。公開しない
---

# demo-and-submit

時刻は `factory/profile.json` の `times` と `./ops clock` で知る。どれも目安で、過ぎても開発は止めない。`main` は `./ops ship` の検査を通ったものだけなので、締め切りまで ship してよい。

## 目安の時刻

| 時刻 | 目安 | 遅れたとき |
| --- | --- | --- |
| 16:00 | 工場が 1 周した（`factory/log.jsonl` に `ship` の `deployed` の行がある） | プロダクトの機能を 1 つに絞る |
| 17:30 | `/pitch` の台本と数字の出所がそろい、judge の講評がある | `/status` の合格数で台本を確定する |
| 20:00 | 提出の作業を始めた（`submit_start`。`publish-submission`） | オーケストレーターが毎周、人に知らせる |

## 動画

動画は提出の必須項目だが、このループでは作らない（操作者の方針）。URL が届いたら `publish/config.json` の `submission.video_url` と `publish/README.md` に書く。

## 数字の出所

台本と README の数字は次の出所だけから取る。作らず、丸めて強めない。

| 数字 | 出所 |
| --- | --- |
| シナリオの合格数（例: 7/10 から 10/10） | `factory/log.jsonl` の `adopt` の行 |
| 1 周の所要時間 | `factory/log.jsonl` の、課題の `cmd start` から `ship deployed` までの `ts` の差 |
| 並列で動かしたレーンの数 | `factory/log.jsonl` の `lanes` の行 |
| 人が介入した回数 | `factory/DECISIONS.md` の `Decided` の行数 |
| AI が止まった回数 | `factory/DECISIONS.md` の `Stops` の行数 |
| 課題の規模（件数、時間） | `spec/SPEC.md` の「利用者と課題」に書いた出典つきの値。出典がなければ「仮の値」と言う |

## 90 秒の台本

英語で、ナレーションは約 130 語。字幕を付け、早回しの部分は画面に倍率を出す。弱点を 1 つ言う（例: 対応する申請の種類が 1 つだけ）。

| 秒 | 画面 | 言うこと |
| --- | --- | --- |
| 0–10 | できたアプリが課題を解いている画面 | 誰が何に困っているかを 1 文で |
| 10–25 | 工場の全体図（仕様、人の承認、生成、隠しシナリオ、デプロイ） | 工場の入力と出力。シナリオは生成する agent に見せないこと |
| 25–60 | 工場が動く実演（早回し可）: 仕様の変更、承認、ログ、合格数の変化、新しい URL | 人が触るのは承認だけで、工場が失敗を直してデプロイし直すこと |
| 60–75 | 変更後のアプリの結果 | 利用者に何が返るか |
| 75–90 | 数字、弱点、次の一手 | 1 周の所要時間、独自データで精度が上がること、日本から世界への広げ方 |

## README

公開する README は `publish/README.md` を英語で書く。`TODO(` が残っていると `./ops publish scan` が失敗する。

- 最初の 3 行に、1 文の説明、動画の URL、アプリの URL を置く。
- 続けて、課題と利用者、工場の図と自動化した SDLC の段階、動かし方（1 コマンド）、数字の表（出所の列を埋める）、チームと役割を書く。
- 「Built before the event」と「Built today」を必ず書き、実態と合わせる。

## 提出前の確認項目

`/submit-check` は次を確かめ、何も直さない。

| id | 確認すること | 方法 |
| --- | --- | --- |
| SC01 | repo が public で、`main` が走査を通った 1 commit だけになっている | `./ops publish check` が `FAIL` を出さない |
| SC02 | 秘密の値と denylist の語がない | `./ops publish export` と `./ops publish scan` |
| SC03 | 単体テストと隠しシナリオが通る | `./ops verify . sc03` |
| SC04 | 最新の「CI and Deploy」の実行が成功している | `gh run list -w deploy.yml -L 1` |
| SC05 | アプリの URL が応答し、denylist の語を返さない | `./ops smoke <app_url>` |
| SC06 | README に動画とアプリの URL、2 つの申告の節がある | `publish/README.md` と `./ops publish scan` |
| SC07 | `publish/config.json` の `submission` の 3 項目に `unset` がない | `jq .submission publish/config.json` |
| SC08 | ログアウトした状態で repo が開け、公開しないファイルがない | 人がブラウザで確かめる |
| SC09 | 履歴に秘密の値がない（あれば無効にした） | `./ops publish scan` の履歴の行 |
| SC10 | 動画がログアウトした状態で再生できる | 人がブラウザで確かめる |

- 提出は 1 回だけ送り、再提出しない（`hackathon-brief` の「避けること」）。
