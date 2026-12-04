---
description: 17:30 の GT-B に向けて、90 秒の台本、README の下書き、数字の出所の表を作り、judge に講評させる。動画は作らない。
---

`factory-core`、`hackathon-brief`、`demo-and-submit` を読む。

1. 数字を集める。`factory-core` の「数字の扱い」の表の出所だけから取り、表にする（数字、値、出所のファイルと行）。取れない数字は「なし」と書き、台本に使わない。
2. `docs/05-ideas-and-pitch.md` の構成で、90 秒の英語の台本を書く（秒、画面、ナレーションの 3 列）。ナレーションは約 130 語にする。
3. `publish/README.md` の `TODO(` を、分かるものだけ埋める。URL は `publish/config.json` に値があるときだけ書く。
4. `judge` agent に台本と `publish/README.md` を渡す。返ってきた JSON の指摘のうち、`fix` が台本か README で直せるものを 1 回だけ直す。
5. `factory/DECISIONS.md` の `Pending` に G4 の行を足す。問いは「この台本と数字で凍結するか」、既定値は「凍結する」、期限は 18:30。

報告は数字の表、台本、judge の点数（直す前と直した後）、足した G4 の行の id にする。
