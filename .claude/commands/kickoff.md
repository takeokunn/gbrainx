---
description: 12:00〜12:30 に、題材の候補を比べて G1 の判断材料を出す。何も書き換えず、人の決定を待たずに推奨を 1 つ示す。
argument-hint: "[候補の題材や制約。省略可]"
---

`factory-core` と `hackathon-brief` を読み、`bash factory/doctor.sh` と `bash factory/clock.sh` を実行する。

1. `docs/05-ideas-and-pitch.md` の案と `$ARGUMENTS` から候補を 3 つまで選ぶ。
2. 候補ごとに次の表を埋める。根拠のない欄は「不明」と書く。

   | 列 | 中身 |
   | --- | --- |
   | RFS | YC の題名 |
   | 利用者と課題 | 1 文。測れる量を入れる |
   | 最初の顧客 | 具体的な組織の種類 |
   | 工場が自動化する段階 | SDLC の 8 段階のどれか |
   | 隠しシナリオの例 | 外から確かめられる入力と期待する出力を 3 つ |
   | 16:00 までに一周できるか | できる、危うい、できない。理由を 1 文 |
   | J1〜J5 の弱い点 | `hackathon-brief` の評価の観点で最も弱いもの |

3. 推奨を 1 つ選び、理由を 2 文で書く。
4. `factory/DECISIONS.md` の `Pending` に G1 の行を足す。選択肢は候補、既定値は推奨、期限は書かない（G1 は既定値で進めない）。
5. 止まる。`spec/SPEC.md` の先頭と `factory/profile.json` の `product` は人が書く（G1）。

報告は表と、`doctor.sh` の FAIL と warn の行だけにする。
