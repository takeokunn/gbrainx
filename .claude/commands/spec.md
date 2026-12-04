---
description: 要件や条例の変更を仕様の差分にし、人の承認待ち（ゲート G2）にして止まる。
argument-hint: <変更の内容、URL、改正の本文>
---

`factory-core`、`spec/SPEC.md`、`factory/DECISIONS.md` を読み、`bash factory/clock.sh` を実行する。

1. 凍結（`freeze`）を過ぎていれば編集しない。`factory/DECISIONS.md` の `Pending` に G4 の行を足して止まる。
2. `spec/SPEC.md` に次の変更を反映する最小の編集を考える: $ARGUMENTS
3. G1 の部分（利用者と課題）は変えない。変更が G1 と食い違うなら編集せず、`Pending` に G1 の行を足して止まる。
4. 振る舞いは「入力 -> 期待する出力」の形で書き、外から確かめられるものにする。隠しシナリオの中身を推測して書かない。
5. `spec/SPEC.md` を編集し、`jj diff --git spec/SPEC.md` を表示する。
6. `Pending` に G2 の行を足す。問いは「この仕様で工場を回すか」とし、推奨を書く。期限は書かない。この行は知らせで、承認は人が端末で `bash factory/run.sh` を実行し `y` を入力して行う。
7. 止まる。`factory/run.sh` は実行しない（`guard.sh` が止める）。

報告は差分と、足した行の id だけにする。
