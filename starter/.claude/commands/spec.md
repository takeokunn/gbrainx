---
description: 要件や条例の変更を仕様の差分にし、人の承認待ち（ゲート G2）にして止まる。
argument-hint: <変更の内容、URL、改正の本文>
---

`spec/SPEC.md` と `factory/DECISIONS.md` を読む。

1. 次の変更を反映する、`spec/SPEC.md` への最小の編集を考える: $ARGUMENTS
2. G1 の先頭部分（RFS の題材、利用者、課題）は変えない。変更が G1 と食い違うなら編集せず、`factory/DECISIONS.md` の `Pending` に `G1` の行を足して止まる。
3. `spec/SPEC.md` を編集し、`jj diff --git spec/SPEC.md` を表示する。
4. `factory/DECISIONS.md` の `Pending` に `G2` の行を足す。問いは「この仕様で工場を回すか」とし、推奨を書く。期限は書かない。この行は知らせで、承認は人が `factory/run.sh` で `y` を入力して行う。
5. 止まる。`factory/run.sh` は実行しない。
