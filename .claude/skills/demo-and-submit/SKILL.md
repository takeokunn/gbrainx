---
name: demo-and-submit
description: 終盤の進め方。目安の時刻、90 秒の台本、開発を止めない動画の撮り方、README、提出前の確認項目を定める。/pitch、/status、/submit-check が読む。公開しない
---

# demo-and-submit

時刻は `factory/profile.json` の `times` と `bash factory/clock.sh` で知る。どれも目安で、過ぎても開発は止めない。凍結もない。締め切りまで ship してよいのは、`main` がいつでも提出できる状態にあるから（`ship.sh` が CI と同じ typecheck、lint、test、build を通したものだけを push し、デプロイの後に smoke する。壊れたら `rollback.sh dev`）。

## 目安の時刻

| 時刻 | 目安 | 遅れたとき |
| --- | --- | --- |
| 16:00 | 工場が 1 周した（`factory/log.jsonl` に `ship` の `deployed` の行がある） | プロダクトの機能を 1 つに絞る |
| 17:30 | `/pitch` の台本と数字の出所がそろい、`judge` の講評がある | 発表担当が `/status` の合格数で台本を確定する |
| 19:45 | 動画を上げ、URL を `publish/README.md` に書いた | 手元の MP4 を残し、置き場所を変える |
| 20:00 | 提出の作業を始めた（`submit_start`。`publish-submission`） | 最後の線。過ぎたら lead が毎周、人に知らせる |

## 動画

- dev の URL を撮る。撮り直しのために ship を止めない。
- 場面ごとに短いテイクで撮る。撮影中にデプロイが入って画面が変わったら、その場面だけ撮り直す。直近の ship は `/status` で見る。
- 最後に撮り直すのは、新しい機能が映る場面だけにする。課題の説明と工場のログの場面は前に撮ったものを使う。

## 90 秒の台本

構成は `docs/05-ideas-and-pitch.md` の「90 秒動画の構成」に従う（最初の 10 秒でプロダクト、課題、工場が動く、できたもの、数字の順）。

- ナレーションは英語で約 130 語。字幕を付ける。早回しの部分は画面に倍率を出す。
- 数字は `factory-core` の「数字の扱い」の出所から取る。`[measured]` でない数字は言わない。
- 弱点を 1 つ言う（例: 対応する申請の種類が 1 つだけ）。

## README

公開する README は `publish/README.md` を英語で書く。`TODO(` が残っていると `publish/scan.sh` が失敗する。

- 最初の 3 行に 1 文の説明、動画の URL、アプリの URL を置く。
- 「Built before the event」と「Built today」を必ず書き、実態と合わせる。
- 数字の表は出所の列を埋める。

## 提出前の確認項目

`/submit-check` は次を確かめ、何も直さない。

| id | 確認すること | 方法 |
| --- | --- | --- |
| SC01 | repo が public で、`main` が走査を通った 1 commit だけになっている | `bash publish/check-public.sh` が `FAIL` を出さない |
| SC02 | 秘密の値と denylist の語がない | `bash publish/export.sh` と `bash publish/scan.sh` |
| SC03 | 単体テストと隠しシナリオが通る | `bash factory/verify.sh app scenarios` |
| SC04 | 最新の「CI and Deploy」の実行が成功している | `gh run list -w deploy.yml -L 1` |
| SC05 | アプリの URL が応答し、denylist の語を返さない | `bash publish/smoke.sh <app_url>` |
| SC06 | README に動画とアプリの URL、2 つの申告の節がある | `publish/README.md` と `publish/scan.sh` |
| SC07 | `publish/config.json` の `submission` の 3 項目に `unset` がない | `jq .submission publish/config.json` |
| SC08 | ログアウトした状態で repo が開け、`docs/` がない | 人がブラウザで確かめる |
| SC09 | 履歴に秘密の値がない（あれば無効にした） | `publish/scan.sh` の履歴の行 |
| SC10 | 動画がログアウトした状態で再生できる | 人がブラウザで確かめる |
