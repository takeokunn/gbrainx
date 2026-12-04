---
description: lead のセッションで主のループを回す。合格数を上げる候補を選び、implementer と verifier に渡し、adopt.sh の判定で採否を決める。
argument-hint: "[回す周の数。省略すると次の時刻ゲートまで]"
---

`factory-core`、`factory-loop`、`cloudflare-deploy` の「アプリの形」を読む。

0. セッションの開始: `bash factory/doctor.sh` を実行する。FAIL があれば直せるものを直し、直せなければ `Stops` に書いて止まる。`bash factory/event.sh cmd start build` を実行する。
1. `factory/plan.md`、`factory/DECISIONS.md`、`factory/state.json` を読む。`bash factory/clock.sh` で次の時刻ゲートを確かめる。凍結（`freeze`）を過ぎていれば何も実装せず、`demo-and-submit` に従う。
2. `factory-loop` の「ループの手順」を、`$ARGUMENTS` の周の数か次の時刻ゲートまで回す。
3. 周ごとに `factory/plan.md` の `Runs` に 1 行を足す。
4. 終わったら `bash factory/event.sh cmd end build` を実行する。

報告は 5 行以内にする。

1. 最新の合格数（`adopt.sh` の JSON から）と、開始時からの変化
2. 採用、維持、差し戻しの件数
3. `Pending` に足した行の id
4. `Stops` に足した行
5. 次の時刻ゲートと残り分数
