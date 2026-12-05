---
description: 提出のあとに、ログと決定の記録から振り返りを書く。次の大会のために、プロンプトとスクリプトの変更案を出す。変更そのものはしない。
---

`factory/log.jsonl`、`factory/DECISIONS.md`、`factory/plan.md`、`factory/state.json` を読む。`scenarios/` は読まない。

1. 時系列: `profile.json` の目安の時刻ごとに、目安と実際に条件を満たした時刻を表にする（`log.jsonl` の `ts` から）。あわせて `ship` の回数と、`adopt` の `revert` の回数を数える。
2. 止まった理由: `Stops` の行を、hook、G1 か G2 の待ち、`./ops ship` の失敗、検証の失敗、時間切れ、その他に分けて数える。
3. 見落とした兆し: 遅れたゲートごとに、その前にログに出ていた兆し（同じシナリオの失敗が続いた、`Pending` が溜まったなど）を 1 つ挙げる。
4. 変更案: 1 件ごとに、対象のファイル、変えること、理由、根拠（ログの行か `DECISIONS.md` の行）を書く。根拠のない案は書かない。
5. 結果を `factory/RETRO.md` に書く。

報告は変更案の一覧だけにする。
