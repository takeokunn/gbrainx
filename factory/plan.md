# 工場の計画

オーケストレーターだけが書く。1 行が 1 課題。手順は `.claude/skills/factory-loop/SKILL.md`。

## Queue

- 状態は `todo`、`doing`、`shipped`、`reverted`、`held` のどれか。
- 範囲は書いてよいパスの glob。空なら配らずに `Held` に移す。
- 共有は共有ファイルを触る課題なら `yes`（オーケストレーターが自分で ship する）。

| id | 対象（仕様の節、落ちたシナリオ、指摘） | 範囲 | 共有 | レーン | 状態 |
| --- | --- | --- | --- | --- | --- |
| T0 | 契約と土台（型、辞書、画面の殻、`/demo` の登録、フォント） | `app/demo/model.ts`、`app/demo/i18n.ts`、`app/routes/demo.tsx`、`app/routes.ts`、`app/root.tsx` | yes | - | shipped |
| T1 | 状態・タイミング・固定データ（SPEC A-3） | `app/demo/use-demo.ts`、`app/demo/controller.ts`、`app/demo/*.test.ts` | no | 1 | shipped |
| T2 | ヘッダー（A-1 のヘッダー行と進行バー） | `app/demo/header.tsx`、`app/demo/header.test.tsx` | no | 1 | shipped |
| T3 | ファクトリー画面（A-1 の全行） | `app/demo/factory-view.tsx`、`app/demo/factory/**` | no | 2 | shipped |
| T4 | ライブ画面（A-2 の全セル） | `app/demo/agent-view.tsx`、`app/demo/agent/**` | no | 3 | shipped |
| T5 | LP（A-5。LP の日英辞書を含む） | `app/routes/home.tsx`、`app/lp/**` | no | 3 | shipped |
| T0b | レベル B の契約（型、API の入口、`/api/*` の登録） | `app/server/types.ts`、`app/server/api/handler.ts`、`app/routes/api.ts`、`app/routes.ts` | yes | - | shipped |
| T8 | B2 秘密除去と、モックのデモデータ（記憶ページ、セッションログ） | `app/server/scrub/**`、`app/server/demo-data/**` | no | 2 | shipped |
| T8b | 秘密検出の修正 | `app/server/scrub/**` | no | 2 | shipped |
| T9+T10 | B3 蒸留と B4 枝刈り分類（Claude API、失敗時は mock） | `app/server/distill/**`、`app/server/prune/**` | no | 1 | shipped |
| T11 | B-3 Exchange API、台帳、ウォレット（既定はメモリ保持） | `app/server/api/**`、`app/server/ledger/**` | no | 1 | shipped |
| T12 | MCP サーバー（stdio、search/simulate/buy/mount。`mcp/`。npm には出さない旧サーバー） | `mcp/**` | no | 次に空いたレーン | shipped |
| T7 | `?mode=mock|live` の切り替え口 | `app/demo/live/**`、`app/demo/use-demo.ts` の接続部分 | no | 1 | shipped |
| T7b | T7 と T12 の検収指摘修正 | `app/demo/**`、`mcp/**` | no | 1 | shipped |
| T13 | セッション中継（フック、`/sessions/:id/events`） | `mcp/hook/**`、`app/server/session/**`、`relay/**` | no | 次に空いたレーン | shipped |
| T17 | E2E の仕組みと公開 URL の動作確認（レベル A、レベル B） | `e2e/**`、`package.json` の e2e 項目と依存、`pnpm-lock.yaml` | no | 次に空いたレーン | shipped |
| T18 | 検収指摘の修正 | `app/demo/**`、`app/lp/**`、`e2e/**` | no | 次に空いたレーン | shipped |
| T19 | compile ゲートの配線と入力 scrub | `app/server/api/**` | no | 1 | shipped |
| T20 | T9/T10/T11 の検収指摘修正 | `app/server/**` | no | 1 | shipped |
| T21 | レベル B の E2E | `e2e/**` | no | 1 | shipped（`e2e/api/level-b.e2e.ts`、`e2e/api/mcp-relay.e2e.ts`。公開 URL の SSE を使うテストは `test.skip`、D12） |
| T15/T16/A-4 | 日英対応、デザイン原則、公開 URL の確認 | 確認対象に応じて決める | no | - | shipped（辞書は `app/demo/i18n.ts`、`app/lp/i18n.ts`、確認は `e2e/demo.e2e.ts`、`e2e/lp.e2e.ts`、`./ops smoke`） |
| Live E2E | 公開 URL で live の E2E を回し、実況に報告 | 確認手順に応じて決める | no | - | held（公開 URL での実行待ち） |
| T14 | 実機の E2E（Claude Code、人が手元で回す） | 手順書 | no | - | held（人の作業） |
| T6 | 公開と予備（公開 URL で A-4 を通す、90秒の録画） | T2〜T5 のあと。録画は人 | no | - | held（人の作業） |

## 追加仕様

ハンドオフのタスク番号は本 run と別体系。Typeform は T25 に含める。

| id | 対象 | 範囲 | 共有 | レーン | 状態 |
| --- | --- | --- | --- | --- | --- |
| T23 | 追加仕様、画面資料、固定データの取り込み | `spec/**`、`factory/plan.md` | yes | 1 | shipped（`spec/SPEC.md`、`spec/data/`、`spec/design/`） |
| T24 | `/demo` 3 画面の作り直し | `app/demo/**`、`app/routes/demo.tsx` | no | 2 | shipped（`app/demo/factory-view.tsx`、`agent-view.tsx`、`earnings-view.tsx`） |
| T25 | `/` と `/sell`、Typeform の導線 | `app/lp/**`、`app/routes/home.tsx`、`app/routes/sell.tsx`、`app/routes.ts`、`package.json`、`pnpm-lock.yaml` | yes | 3 | shipped |
| T26 | 秘密除去の修正 | `app/server/scrub/**` | no | - | 取り下げ（秘密除去の本体は `packages/core/src/scrub.ts` に移り、D32・D33 の変更はそこに入った） |
| T27 | relay の修正 | `relay/**` | no | 5 | shipped（`relay/hook.mjs`、`relay/hook.test.js`） |
| T29 | mount→load の一括改名（T21 と T27 の出荷後） | API、MCP、relay、SessionEvent 型、テスト、E2E | no | - | held（`mcp/server.js` と `app/server/api/` は `mount` のまま。D16） |

## Runs

| 時刻 | id | ship の commit | verdict | 合格数 | 備考 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-05T02:29Z | trial-T1 | 履歴の置き換え前 | adopt | 1/1 | 試運転。lane 1。`./ops verify .work/lane-1 T1` の 1 回目と 2 回目は `ops` の相対パスの不具合による無効な実行（`revert` と記録したが取り消し）。修正後の 1 回目で adopt、単体テスト pass |
| 2026-12-05T02:29Z | trial-T2 | 履歴の置き換え前 | 上の trial-T1 の行と同じ verify（T1 と T2 を含む main に対する 1 回） | | 試運転。lane 2。T2 単独の verify は行っていない |
| 2026-12-05T05:10Z | T1 | 履歴の置き換え前 | adopt | 1/1 | 本番。lane 1（Codex）。単体テスト pass |
| 2026-12-05T05:10Z | T2 | 履歴の置き換え前 | 未計測 | | 本番。lane 1（Codex） |
| 2026-12-05T05:10Z | T3 | 履歴の置き換え前 | keep | 1/1 | 本番。lane 2（Claude） |
| 2026-12-05T05:11Z | T4 | 履歴の置き換え前 | keep | 1/1 | 本番。lane 3（Claude） |
| | T5 | 履歴の置き換え前 | 未計測 | | main@origin の反映。commit の説明を確認 |
| | T8/T8b | 履歴の置き換え前 | 未検収 | | main@origin の反映。T8b の検収待ち |
| | T9/T10/T11/T12/T13/T17 | 履歴の置き換え前 | 未検収 | | main@origin の反映。T13 は検収待ち |
| | T18 | 履歴の置き換え前 | 未検収 | | main@origin の反映 |
| | T7/T7b | 履歴の置き換え前 | 未検収 | | main@origin の反映。T7b は demo と MCP の live failure 対応 |
| | T19 | 履歴の置き換え前 | 未検収 | | compile ゲート配線と LLM 入力 scrub の main@origin 反映。検収待ち |
| | T20 | 履歴の置き換え前 | 未検収 | | main@origin の反映 |

commit の id は、公開のための履歴の置き換え（P2）で消えたため、この表には書かない。

## Held

| id | 保留の理由 | 再開の条件 |
| --- | --- | --- |
| T14 | 人の手元の Claude Code と API キーが要る | T11〜T13 が main に入り、人が着手したとき |
| T6 | 90 秒の録画は人の作業 | 人が録画するとき |
| T29 | `mount` から `load` への一括改名は T21 と T27 の出荷後に行う方針（D16）。`mcp/server.js` と `app/server/api/` は `mount` のまま | 提出後に着手するとき |
| Live E2E | 公開 URL の SSE が 0 件で閉じるため、SSE を使う E2E が `test.skip`（D12） | 公開 URL の SSE が直ったとき |
| B5 | SPEC で当日は作らない | なし |

- 試運転の跡: T2 の `/health` は残す。
