---
description: 要件や条例の変更を spec/SPEC.md に反映し、そのまま /build に引き渡す。人の承認では止まらない。G1 の部分は編集しない。
argument-hint: <変更の内容、URL、改正の本文>
---

`factory-core`、`spec/SPEC.md`、`factory/DECISIONS.md` を読み、`bash factory/clock.sh` を実行する。

1. `spec/SPEC.md` に次の変更を反映する最小の編集を考える: $ARGUMENTS
2. G1 の部分（利用者と課題）は変えない。変更が G1 と食い違うなら編集せず、`Pending` に G1 の行を足して止まる。
3. 振る舞いは「入力 -> 期待する出力」の形で書き、外から確かめられるものにする。隠しシナリオの中身を推測して書かない。
   `$ARGUMENTS` が `spec/design/` を指すときは、`spec/design/README.md` の画面ごとに振る舞いを足し、見た目の細部は書き写さずに「`spec/design/<file>` に合わせる」と書く。
4. `spec/SPEC.md` を編集し、`jj diff --git spec/SPEC.md` を表示する。
5. commit も push もしない。編集は次の `/build` が最初の ship に含めて push する。
6. 実装に進むため `/build` を勧める。

報告は差分と、`/build` に渡す次の候補だけにする。
