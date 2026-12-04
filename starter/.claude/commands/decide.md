---
description: 人の承認待ちを一覧するか、答えを記録する。引数なしなら Pending を一覧し、「<id> <choice>」なら記録する。
argument-hint: "[<id> <choice>]"
---

`factory/DECISIONS.md` と現在の時刻（`date +%H:%M`）を読む。

- 引数がなければ、`Pending` の行を 1 行ずつ出す。id、ゲート、問い、推奨の既定値、期限までの残り分数を書く。期限を過ぎた行を先に出し、その既定値がもう適用されていると書く。何も変えない。
- `$ARGUMENTS` が `<id> <choice>` なら、その行を `Pending` から `Decided` に移し、選んだもの、現在の時刻、「human」を書く。選んだものが仕様の変更を求めるなら `/spec`、仕様の差分がすでにあるなら `bash factory/run.sh` を、次に実行するコマンドとして伝える。そのコマンドは実行しない。
