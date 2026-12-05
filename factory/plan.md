# 工場の計画

オーケストレーターだけが書く。1 行が 1 課題。手順は `.claude/skills/factory-loop/SKILL.md`。

## Queue

- 状態は `todo`、`doing`、`shipped`、`reverted`、`held` のどれか。
- 範囲は書いてよいパスの glob。空なら配らずに `Held` に移す。
- 共有は共有ファイルを触る課題なら `yes`（オーケストレーターが自分で ship する）。

| id | 対象（仕様の節、落ちたシナリオ、指摘） | 範囲 | 共有 | レーン | 状態 |
| --- | --- | --- | --- | --- | --- |
| T0 | 契約と土台（型、辞書、画面の殻、`/demo` の登録、フォント） | `app/demo/model.ts`、`app/demo/i18n.ts`、`app/routes/demo.tsx`、`app/routes.ts`、`app/root.tsx` | yes | - | shipped |
| T1 | 状態・タイミング・固定データ（SPEC A-3） | `app/demo/use-demo.ts`、`app/demo/controller.ts`、`app/demo/*.test.ts` | no | 1 | todo |
| T2 | ヘッダー（A-1 のヘッダー行と進行バー） | `app/demo/header.tsx`、`app/demo/header.test.tsx` | no | 1 | todo |
| T3 | ファクトリー画面（A-1 の全行） | `app/demo/factory-view.tsx`、`app/demo/factory/**` | no | 2 | todo |
| T4 | ライブ画面（A-2 の全セル） | `app/demo/agent-view.tsx`、`app/demo/agent/**` | no | 3 | todo |
| T5 | LP（A-5。LP の日英辞書を含む） | `app/routes/home.tsx`、`app/lp/**` | no | 次に空いたレーン | todo |
| T15 | 日英対応の点検（`/demo` と LP の全文言が辞書から出る、`?lang=en`） | T1〜T5 のあと、差分を見て範囲を決める | no | - | held |
| T16 | デザイン原則の点検（SPEC C の禁止項目） | T15 のあと | no | - | held |
| T6 | 公開と予備（公開 URL で A-4 を通す、90秒の録画） | T2〜T5 のあと。録画は人 | no | - | held |

## Runs

| 時刻 | id | ship の commit | verdict | 合格数 | 備考 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-05T02:29Z | trial-T1 | 83827689 | adopt | 1/1 | 試運転。lane 1。`./ops verify .work/lane-1 T1` の 1 回目と 2 回目は `ops` の相対パスの不具合による無効な実行（`revert` と記録したが取り消し）。修正後の 1 回目で adopt、単体テスト pass |
| 2026-12-05T02:29Z | trial-T2 | 60a36860 | 上の trial-T1 の行と同じ verify（T1 と T2 を含む main に対する 1 回） | | 試運転。lane 2。T2 単独の verify は行っていない |

## Held

| id | 保留の理由 | 再開の条件 |
| --- | --- | --- |
| T7〜T14 | レベル B（実装）。SPEC D「実装は余力」 | T6 まで終わり、人が着手を求めたとき |

- 試運転の跡: T2 の `/health` は残す。
- 試運転の跡: T1 のトップページの文言は本番の最初のトップページの課題が置き換える。
