---
description: lead のセッションで主のループを回す。候補を選んで implementer に渡し、ship.sh で main に push し、adopt.sh の判定で採否を決める。
argument-hint: "[回す周の数。省略すると 4 周]"
---

`factory-core`、`factory-loop`、`cloudflare-deploy` の「アプリの形」を読む。

0. セッションの開始: `factory-loop` の「セッション開始」に従う（`doctor.sh`、`event.sh cmd start build`、`plan.md`、`DECISIONS.md`、`state.json` の読み取り、`clock.sh`）。
1. `spec/` に push していない編集（`/spec` の結果）があれば、`bash factory/ship.sh -m "spec: <要約>" spec` で先に push する。
2. `factory-loop` の「ループ」を `$ARGUMENTS` の周の数だけ回す。時刻では止めない。候補は 2〜3 件を並列にし、各候補は `ship.sh` で push する。`adopt.sh` は ship の後に並行で回し、`revert` なら次の ship で `jj revert` を出す。dev の URL が壊れたら先に `bash factory/rollback.sh dev` を実行する。
3. 周ごとに `factory/plan.md` の `Runs` に 1 行を足す。
4. 終わったら `bash factory/event.sh cmd end build` を実行する。

報告は 5 行以内にする。

1. 最新の合格数（`adopt.sh` の JSON から）と、開始時からの変化
2. ship した件数と、採用、維持、差し戻しの件数
3. `Pending` に足した行の id
4. `Stops` に足した行
5. 提出の作業の開始（`submit_start`）までの残り分数
