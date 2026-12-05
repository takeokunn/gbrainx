---
name: demo-and-submit
description: 17:30 以降の終盤の進め方。時刻ゲート、90 秒の台本、README、凍結の規則、提出前の確認項目を定める。/pitch、/status、/submit-check が読む。公開しない
---

# demo-and-submit

終盤は機能より提出を優先する（`factory-core` の優先順位 1）。時刻は `factory/profile.json` の `times` と `bash factory/clock.sh`。公開と URL の確定は `publish-submission` に従う。

## 時刻ゲート

| 時刻 | ゲート | 条件 | 満たさないときの対処 |
| --- | --- | --- | --- |
| 16:00 | GT-A 工場の一周 | `factory/log.jsonl` に `ship` の `deployed` の行がある | デプロイの段を外し、手元の URL で見せる。プロダクトの機能を 1 つに絞る |
| 17:30 | GT-B 台本 | `/pitch` の台本と数字の出所がそろい、`judge` の講評がある | 発表担当が `/status` の合格数と `DECISIONS.md` の行数で台本を確定する |
| 18:30 | GT-C 凍結 | 18:30 に `guard.sh` が自動で `app/` の編集を止める。行の記録は要らない | 人の操作は要らない。解除は `FREEZE_OVERRIDE=1` だけ |
| 18:45 | GT-D 清書 | `publish/scan.sh` が通り、人が `publish/push.sh` を実行した | 走査の失敗を先に直す。20:00 までに通らなければ private repo の内容を出す方法を人が決める |
| 19:15 | GT-E URL の確定（G2） | `publish-submission` の P6 が済んだ | 動作する URL を 1 つ選び、残りは後回しにする |
| 19:20 | GT-F 動画 | 動画が上がり、ログアウトした状態で再生できる | 手元の MP4 を残し、置き場所を変える |
| 19:30 | GT-G 提出 | `/submit-check` がすべて合格した | 不合格の項目を README に正直に書き、すぐ出す |

- 時刻を過ぎたゲートの作業は新しく始めない。始めるなら `DECISIONS.md` の `Pending` に理由を書く。答えを待たず、既定値（始めない）で進む。

## 凍結の規則

- 18:30 以降に触ってよいのは `publish/README.md`、`publish/config.json`、`factory/DECISIONS.md`、`factory/plan.md`、台本だけ。
- `app/` を直すのはデモの流れが動かない不具合だけ。人が `FREEZE_OVERRIDE=1` を付けて Claude Code を起動し、`DECISIONS.md` の `Stops` に理由を書いてから直す。直した変更は `ship.sh` で出す。直したら `publish-submission` の P1 からやり直す。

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
| SC01 | 走査が通った清書が public repo の `main` にある | `bash publish/check-public.sh` の `main` と、`push.sh` の記録した `publish pushed` の行 |
| SC02 | 秘密の値と denylist の語がない | `bash publish/export.sh main` と `bash publish/scan.sh` |
| SC03 | 単体テストと隠しシナリオが通る | `bash factory/verify.sh app scenarios` |
| SC04 | 凍結が守られた（18:30 以降に、`FREEZE_OVERRIDE` の理由のない `app/` の ship がない） | `factory/log.jsonl` の `ship` の `ts` と `factory/DECISIONS.md` の `Stops` |
| SC05 | アプリの URL が応答し、denylist の語を返さない | `bash publish/smoke.sh <app_url>` |
| SC06 | README に動画とアプリの URL、2 つの申告の節がある | `publish/README.md` と `publish/scan.sh` |
| SC07 | `publish/config.json` の `submission` の 4 項目に `unset` がない | `jq .submission publish/config.json` |
| SC08 | public repo の名前が最終のものと一致する | `check-public.sh` の `repo` の行 |
| SC09 | 本番のデプロイ元が 1 つ | `publish/config.json` の `deploy_source` と `factory/log.jsonl` の `deploy` の行 |
| SC10 | 動画がログアウトした状態で再生できる | 人がブラウザで確かめる |
