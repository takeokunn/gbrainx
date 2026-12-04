---
description: 人の承認待ちを一覧するか、答えを記録する。引数なしなら Pending を一覧し、「<id> <choice>」なら記録する。
argument-hint: "[<id> <choice>]"
---

`factory/DECISIONS.md` を読み、`date +%H:%M` で現在の時刻を得る。

- 引数がなければ、`Pending` の行を 1 行ずつ出す。id、ゲート、問い、推奨の既定値、期限までの残り分数を書く。期限を過ぎた行を先に出し、その既定値がもう適用されていると書く。何も変えない。
- `$ARGUMENTS` が `<id> <choice>` なら、その行を `Pending` から `Decided` に移し、選んだもの、現在の時刻、「human」を書く。
- 選んだものが次の操作を求めるなら、コマンドを 1 つ伝え、実行はしない。

  | ゲート | 伝えるコマンド |
  | --- | --- |
  | G1、G2 | 仕様の変更が要るなら `/spec`、差分がすでにあるなら端末で `bash factory/run.sh` |
  | G4 | `/pitch` か `/publish p0` |
  | G5、G6 | `/publish` の該当する段 |

- G2、G5、G6 の行を `/decide` で `Decided` に移しても、承認にはならない。承認は `run.sh` と `push.sh` の `y`、または確認ダイアログで行う。その旨を伝える。
