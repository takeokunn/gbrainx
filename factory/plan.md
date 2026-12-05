# 工場の計画

オーケストレーターだけが書く。1 行が 1 課題。手順は `.claude/skills/factory-loop/SKILL.md`。

## Queue

- 状態は `todo`、`doing`、`shipped`、`reverted`、`held` のどれか。
- 範囲は書いてよいパスの glob。空なら配らずに `Held` に移す。
- 共有は共有ファイルを触る課題なら `yes`（オーケストレーターが自分で ship する）。

| id | 対象（仕様の節、落ちたシナリオ、指摘） | 範囲 | 共有 | レーン | 状態 |
| --- | --- | --- | --- | --- | --- |
| T1 | 試運転: トップページの見出しと説明文の差し替え | `app/routes/home.tsx` | no |  | todo |
| T2 | 試運転: `/health` ルートの追加（200 と JSON `{"ok":true}` を返す） | `app/routes/health.ts` | no |  | todo |

T1 と T2 の範囲は重ならない（`app/routes/home.tsx` と `app/routes/health.ts`）。`app/routes.ts` は共有ファイルなので、route の登録と空の `app/routes/health.ts` はオーケストレーターが先に 1 回の ship で出す（範囲に含めない）。

## Runs

| 時刻 | id | ship の commit | verdict | 合格数 | 備考 |
| --- | --- | --- | --- | --- | --- |

## Held

| id | 保留の理由 | 再開の条件 |
| --- | --- | --- |
