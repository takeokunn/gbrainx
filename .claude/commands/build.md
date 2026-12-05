---
description: オーケストレーターが主のループを回す。課題をレーンに配り、./ops ship で main に push し、./ops verify の判定で採否を決める。
argument-hint: "[回す周の数。省略すると 4 周]"
---

`factory-loop` を読み、「セッションの開始」を済ませる。

1. `spec/` に push していない編集（`/spec` の結果）があれば、`./ops ship -m "spec: <要約>" spec` で先に push する。
2. `factory-loop` の「1 周」を `$ARGUMENTS` の周の数だけ回す。
3. 終わったら `./ops log cmd end build <ok|stopped|failed>` を実行する。

報告は 5 行以内にする。

1. 最新の合格数（`./ops verify` の JSON）と、開始時からの変化
2. ship した件数と、採用、維持、差し戻しの件数、rebase の衝突の件数
3. 最後の `./ops lanes` の出力
4. `Pending` と `Stops` に足した行
5. 提出の作業の開始（`submit_start`）までの残り分数
