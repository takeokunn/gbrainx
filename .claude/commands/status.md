---
description: チーム向けに 1 画面で状態を出す。工場の各段階、シナリオの合格数、承認待ち、公開の段、提出の作業の開始までの時間。
---

`factory/log.jsonl`、`factory/DECISIONS.md`、`factory/state.json`、`publish/config.json` を読み、`bash factory/clock.sh` を実行する。`scenarios/` は読まない。

8 行以内で次を報告する。

1. 最後の工場の実行と最後の `ship` の行。各段階とその状態、最新の `scenarios: X/Y passed` の行。
2. 最良の合格数（`state.json` の `best_pass` と `best_label`）。
3. 人への問い。G1 と G2 の行を先に、次に期限を過ぎたゲート外の行を出す。
4. 最後の実行のあとに `Stops` に書かれたこと。
5. 公開の段（`log.jsonl` の `publish` の行、`submission` のうち `unset` の項目）。
6. 提出の作業の開始（`submit_start`）までの残りの分数（`clock.sh` の出力）。
7. 次にすべきことを 1 つ。
