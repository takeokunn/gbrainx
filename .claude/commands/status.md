---
description: チーム向けに 1 画面で状態を出す。工場の各段階、シナリオの合格数、承認待ち、清書とデプロイの段、次の時刻ゲート。
---

`factory/log.jsonl`、`factory/DECISIONS.md`、`factory/state.json`、`publish/config.json` を読み、`bash factory/clock.sh` を実行する。`scenarios/` は読まない。

8 行以内で次を報告する。

1. 最後の工場の実行と最後の `ship` の行。各段階とその状態、最新の `scenarios: X/Y passed` の行。
2. 最良の合格数（`state.json` の `best_pass` と `best_label`）。
3. 人への問い。G1 と G2 の行を先に、次に期限を過ぎたゲート外の行を出す。
4. 最後の実行のあとに `Stops` に書かれたこと。
5. 清書とデプロイの段（`log.jsonl` の `publish` の行、`deploy_source`、`submission` のうち `unset` の項目）。
6. 次の時刻ゲートと残りの分数（`clock.sh` の出力）。
7. 次にすべきことを 1 つ。
