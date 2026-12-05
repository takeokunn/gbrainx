---
description: 人への問いを一覧するか、答えを記録する。引数なしなら Pending を一覧し、「<id> <choice>」なら記録する。G1 と G2 の行、ゲート外の行を扱う。
argument-hint: "[<id> <choice>]"
---

`factory/DECISIONS.md` を読み、`date +%H:%M` で現在の時刻を得る。

- 引数がなければ、`Pending` の行を 1 行ずつ出す。id、ゲート、問い、推奨の既定値、期限までの残り分数を書く。期限を過ぎたゲート外の行を先に出し、その既定値がもう適用されていると書く。G1 と G2 の行は期限がなく、既定値で進まないと書く。何も変えない。
- `$ARGUMENTS` が `<id> <choice>` なら、その行を `Pending` から `Decided` に移し、選んだもの、現在の時刻、「human」を書く。
- 選んだものが次の操作を求めるなら、コマンドを 1 つ伝え、実行はしない。

  | 行 | 伝えるコマンド |
  | --- | --- |
  | G1 | 人が `spec/SPEC.md` の先頭と `factory/profile.json` の `product` を書いたあと、`/spec` か `/build` |
  | G2 | `/publish` の該当する段 |
  | ゲート外 | 答えに合わせて `/spec` か `/build` |

- G1 と G2 の行を `/decide` で `Decided` に移しても、それ自体は決定の実行にならない。G1 は人が仕様の先頭と `product` を書くことで、G2 は人が端末で `bash publish/push.sh` を実行し `y` を入力することで進む。その旨を伝える。
