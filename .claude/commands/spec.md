---
description: 要件や条例の変更を spec/SPEC.md に反映し、そのまま /build に引き渡す。人の承認では止まらない。G1 の部分は編集しない。
argument-hint: <変更の内容、URL、改正の本文>
---

`spec/SPEC.md` と `factory/DECISIONS.md` を読み、`./ops clock` を実行する。

1. `spec/SPEC.md` に次の変更を反映する最小の編集を考える: $ARGUMENTS
2. G1 の部分（利用者と課題）は変えない。変更が G1 と食い違うなら編集せず、`Pending` に G1 の行を足して止まる。
3. 振る舞いは「入力 -> 期待する出力」の形で、外から確かめられるように書く。隠しシナリオの中身を推測して書かない。
   `$ARGUMENTS` が `spec/design/` を指すときは、`spec/design/README.md` の画面ごとに振る舞いを足し、見た目の細部は書き写さずに「`spec/design/<file>` に合わせる」と書く。
4. 変えた振る舞いごとに、`factory/plan.md` の `Queue` に課題を足す（範囲は画面ごと。`factory-loop` の「課題」）。
5. `spec/SPEC.md` を編集し、`jj diff --git spec/SPEC.md factory/plan.md` を表示する。commit も push もしない。次の `/build` が最初に ship する。

報告は差分と、足した課題の id だけにする。
