# 工場の計画

オーケストレーターだけが書く。1 行が 1 課題。手順は `.claude/skills/factory-loop/SKILL.md`。

## Queue

- 状態は `todo`、`doing`、`shipped`、`reverted`、`held` のどれか。
- 範囲は書いてよいパスの glob。空なら配らずに `Held` に移す。
- 共有は共有ファイルを触る課題なら `yes`（オーケストレーターが自分で ship する）。

| id | 対象（仕様の節、落ちたシナリオ、指摘） | 範囲 | 共有 | レーン | 状態 |
| --- | --- | --- | --- | --- | --- |
| T0 | 契約と土台（型、辞書、画面の殻、`/demo` の登録、フォント） | `app/demo/model.ts`、`app/demo/i18n.ts`、`app/routes/demo.tsx`、`app/routes.ts`、`app/root.tsx` | yes | - | shipped |
| T1 | 状態・タイミング・固定データ（SPEC A-3） | `app/demo/use-demo.ts`、`app/demo/controller.ts`、`app/demo/*.test.ts` | no | 1 | shipped（13134d45） |
| T2 | ヘッダー（A-1 のヘッダー行と進行バー） | `app/demo/header.tsx`、`app/demo/header.test.tsx` | no | 1 | shipped（c8f47bd5） |
| T3 | ファクトリー画面（A-1 の全行） | `app/demo/factory-view.tsx`、`app/demo/factory/**` | no | 2 | shipped（24810bd4） |
| T4 | ライブ画面（A-2 の全セル） | `app/demo/agent-view.tsx`、`app/demo/agent/**` | no | 3 | shipped（f8e32ac4） |
| T5 | LP（A-5。LP の日英辞書を含む） | `app/routes/home.tsx`、`app/lp/**` | no | 3 | doing |
| T0b | レベル B の契約（型、API の入口、`/api/*` の登録） | `app/server/types.ts`、`app/server/api/handler.ts`、`app/routes/api.ts`、`app/routes.ts` | yes | - | doing |
| T8 | B2 秘密除去と、モックのデモデータ（記憶ページ、セッションログ） | `app/server/scrub/**`、`app/server/demo-data/**` | no | 2 | todo（T0b のあと） |
| T11 | B-3 Exchange API、台帳、ウォレット（既定はメモリ保持） | `app/server/api/**`（`handler.ts` を置き換える）、`app/server/ledger/**` | no | 1 | todo（T0b のあと） |
| T9 | B3 蒸留（Claude API、失敗時は mock） | `app/server/distill/**` | no | 次に空いたレーン | todo |
| T10 | B4 枝刈り分類（Claude API、失敗時は mock） | `app/server/prune/**` | no | 次に空いたレーン | todo |
| T7 | `?mode=mock|live` の切り替えと、画面から API への接続 | `app/demo/live/**`、`app/demo/use-demo.ts` の接続部分 | no | T1 の持ち主のあと | todo（T11 のあと） |
| T12 | MCP サーバー（stdio、search/simulate/buy/mount） | `mcp/**` | no | 次に空いたレーン | todo（T11 のあと） |
| T13 | セッション中継（フック、`/sessions/:id/events`） | `mcp/hook/**`、`app/server/session/**` | no | 次に空いたレーン | todo（T11 のあと） |
| T14 | 実機の E2E（Claude Code、人が手元で回す） | 手順書 `docs/` | no | - | held（人の作業） |
| T17 | E2E の仕組みと公開 URL の動作確認（`e2e/**`、Playwright。レベル A の流れ、本物にしたレベル B の流れ） | `e2e/**`、`package.json` の e2e 項目と依存、`pnpm-lock.yaml` | no | 次に空いたレーン | todo（T5 のあと） |
| T15 | 日英対応の点検（`/demo` と LP の全文言が辞書から出る、`?lang=en`） | T1〜T5 のあと、差分を見て範囲を決める | no | - | held |
| T16 | デザイン原則の点検（SPEC C の禁止項目） | T15 のあと | no | - | held |
| T6 | 公開と予備（公開 URL で A-4 を通す、90秒の録画） | T2〜T5 のあと。録画は人 | no | - | held |

## Runs

| 時刻 | id | ship の commit | verdict | 合格数 | 備考 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-05T02:29Z | trial-T1 | 83827689 | adopt | 1/1 | 試運転。lane 1。`./ops verify .work/lane-1 T1` の 1 回目と 2 回目は `ops` の相対パスの不具合による無効な実行（`revert` と記録したが取り消し）。修正後の 1 回目で adopt、単体テスト pass |
| 2026-12-05T02:29Z | trial-T2 | 60a36860 | 上の trial-T1 の行と同じ verify（T1 と T2 を含む main に対する 1 回） | | 試運転。lane 2。T2 単独の verify は行っていない |
| 2026-12-05T05:10Z | T1 | 13134d45 | adopt | 1/1 | 本番。lane 1（Codex）。単体テスト pass |
| 2026-12-05T05:10Z | T2 | c8f47bd5 | 未計測 | | 本番。lane 1（Codex） |
| 2026-12-05T05:10Z | T3 | 24810bd4 | keep | 1/1 | 本番。lane 2（Claude） |
| 2026-12-05T05:11Z | T4 | f8e32ac4 | keep | 1/1 | 本番。lane 3（Claude） |

## Held

| id | 保留の理由 | 再開の条件 |
| --- | --- | --- |
| T14 | 人の手元の Claude Code と API キーが要る | T11〜T13 が main に入り、人が着手したとき |
| B5 | SPEC で当日は作らない | なし |

- 試運転の跡: T2 の `/health` は残す。
