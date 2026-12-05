---
name: factory-core
description: すべての /コマンドと agent が最初に読む共通規則。人が決める地点（G1、G2）、変更してよい範囲、正しさゲート、証拠の種類、数字の扱い、agent の役割、優先順位を定める
---

# factory-core

すべてのコマンドと agent が最初に読む。ループと採否は `factory-loop`、イベントの事実は `hackathon-brief`、終盤と提出は `demo-and-submit`、デプロイは `cloudflare-deploy`、公開は `publish-submission` に従う。

事実の出所は `factory/profile.json`、`spec/SPEC.md`、`hackathon-brief` の 3 つ。`unconfirmed` と `unset` の値はそのまま扱い、推測で埋めない。

## 人が決める地点

人が決めるのは次の 2 つだけ。ほかは AI が決め、理由を記録する。ほかの文書はこの表を参照だけする。

| ゲート | 決めること | 決める人 | いつ | 承認の形 | 機械による強制 | AI が用意するもの |
| --- | --- | --- | --- | --- | --- | --- |
| G1 アイデアの確定 | RFS、利用者、課題の 1 文、最初の顧客 | チーム全員 | 12:30 まで | 人が `spec/SPEC.md` の先頭と `factory/profile.json` の `product` を書く | なし。`/spec` が G1 と食い違う変更を拒む | `/kickoff` の案の比較表 |
| G2 公開 | 履歴を 1 commit に置き換えること、repo を public にすること、提出フォームに載せる URL | 工場担当（置き換え）、操作者（Terraform）、発表担当（URL） | 18:45〜19:15 | 人が端末で `bash publish/push.sh` を実行し `y` を入力する。操作者が Terraform で `visibility` を変えて apply する。URL は `factory/DECISIONS.md` の G2 の行 | agent は `push.sh`、visibility の変更、ref と Actions の実行記録の削除を実行できない（`guard.sh`、`settings.json`） | `/publish` の走査結果と `check-public.sh` の結果 |

- G1 と G2 は既定値で進めない。ほかの問いは `factory/DECISIONS.md` の `Pending` に既定値を付けて書き、その既定値で進む（書き方は `factory-loop` の「承認待ちの書き方」）。
- 人の作業だが承認ではないもの: 隠しシナリオを書く（工場担当、エディタで直接）、台本と動画（発表担当）。AI はこれを待たずに進む。
- 速度のために外した承認: 仕様の差分の承認、`main` への push とデプロイの承認、デモの凍結の判断（18:30 の時刻で `guard.sh` が自動で止める）、毎回の review。理由と残した仕組みは `docs/10-human-in-the-loop.md`。

## 変更してよい範囲

| 区分 | 内容 |
| --- | --- |
| 禁止 | `scenarios/` を読む、一覧する、検索する、編集する。`factory/verify.sh` と `factory/adopt.sh` の実行だけが接点 |
| 禁止 | 他チームの成果物、審査員への連絡、SNS やフォームへの投稿、Cloudflare と GitHub の認証や課金の操作、secret の値の読み書き、repo の設定の変更 |
| 禁止 | 実在の行政サイトや外部サービスへの自動アクセス。デモのデータは架空か公開資料から作る |
| 人の承認が要る | G1、G2。`factory/profile.json` の `times`、`submission`、`team` の変更 |
| 許可 | `app/` の中のすべて（凍結まで）、`spec/SPEC.md`（G1 の部分を除く）、`factory/plan.md`、`factory/DECISIONS.md` への追記、`publish/README.md` と `publish/config.json` の編集、`factory/ship.sh` による `main` への push、`factory/rollback.sh dev` |

- 持ち込みのコード（この雛形）は使ってよいと操作者が判断している。主催者の規則には記載がない [確認済: `hackathon-brief`]。README の「Built before the event」と「Built today」で必ず分けて申告する。

## 正しさゲート

push の前に `factory/ship.sh` が次のものを止める。速度のためでも外さない。

1. 秘密の値、API トークン、`.env` の値が diff に入る（gitleaks）。個人情報は gitleaks では見つからないので、書かない。
2. `app/` が変わったのに `npm run typecheck` か `CLOUDFLARE_ENV=dev npm run build` が通らない。Actions も同じ 2 つを通らなければデプロイしない [確認済: `.github/workflows/deploy.yml`]。

次のものは push の後に確かめ、次の ship で直す。

3. `npm --prefix app test` が通らない。
4. 隠しシナリオの合格数が `factory/state.json` の `best_pass` より減る。
5. `spec/SPEC.md` の振る舞いのうち、以前は動いていたものが動かなくなる。
6. dev の URL が応答しない（`ship.sh` の smoke）。先に `bash factory/rollback.sh dev` で戻す。

次のものはどの時点でも採用しない。

7. `scenarios/` の中身を推測して埋め込んだ分岐（シナリオの入力だけに合わせた特別扱い）。
8. 動画と README に書く数字の出所がたどれない。

## 証拠

| 種類 | 根拠 |
| --- | --- |
| `[measured]` | `factory/adopt.sh` の JSON、`factory/verify.sh` の出力、`factory/log.jsonl` の行、`curl` の応答 |
| `[code]` | `file:line` を示したコードの読み取り |
| `[claimed]` | agent の報告だけ。採否の根拠にならない |

- 採否は `[measured]` で決める。agent の「できました」は `[claimed]` なので、diff と `adopt.sh` で確かめる。
- `hackathon-brief` の事実は付いている状態（確認済、推測、未確認）を変えずに引く。

## 数字の扱い

動画と README の数字は次の出所だけから取る。作らず、丸めて強めない。

| 数字 | 出所 |
| --- | --- |
| シナリオの合格数（例: 7/10 から 10/10） | `factory/log.jsonl` の `verify` と `adopt` の行 |
| 1 周の所要時間 | `factory/log.jsonl` の、候補の `cmd start` から `ship deployed` までの `ts` の差 |
| 人が介入した回数 | `factory/DECISIONS.md` の `Decided` の行数 |
| AI が止まった回数 | `factory/DECISIONS.md` の `Stops` の行数 |
| 課題の規模（件数、時間） | `spec/SPEC.md` の「利用者と課題」に書いた出典つきの値。出典がなければ「仮の値」と言う |

## agent の使いどころ

lead は 1 つだけで、工場担当の対話セッション。候補の選定、workspace の割り当て、ship、`factory/plan.md`、G2 の準備を担う。常駐の調整役や役割ごとの agent は立てない。

| agent | 定義 | 担うこと | 返すもの |
| --- | --- | --- | --- |
| implementer | `.claude/agents/implementer.md` | 候補 1 件の実装。専用の jj workspace で、割り当てたパスだけ編集する | JSON（`factory-loop` の「agent への依頼文」） |
| verifier | `.claude/agents/verifier.md` | 認証、決済、データの削除など、壊すと戻せない変更だけを ship の前に確かめる。編集しない | JSON |
| judge | `.claude/agents/judge.md` | 審査員の目で README と台本を採点する。編集しない | JSON |
| 工場の段階 | `factory/run.sh` の `claude -p` | plan と build。`FACTORY_ROLE=builder` で `app/` だけを編集する。シナリオが通れば `run.sh` が ship する | `factory/log.jsonl` の行 |

- lead は `ship.sh` の結果と `adopt.sh` の判定で次の手を決め、agent の報告では決めない。
- 強制する制約はスクリプトと hooks に置く。プロンプトだけで守らせる規則にはその旨を書く。

## 優先順位

上位を下位と引き換えにしない。

1. 提出の要件（90 秒の動画と GitHub の URL を締め切りまでに出す）
2. 正しさゲートの 1 と 2、公開 URL が応答すること
3. 審査で伝わること（課題の 1 文、工場の一周、検証の数字、人の判断の地点）
4. プロダクトの機能の数
5. コードの見た目と抽象化

## 候補の記録

`factory/plan.md` の `Queue` に足す前に、次を埋める。空欄があれば `Held` に置き、実装しない。

- 対象（仕様の節、失敗したシナリオ名、judge の指摘、dev の URL で人が見つけたこと）
- 仮説と、変わると予想する指標（合格数、動画で見せる場面）
- 触るパス（`app/` の下に限る）
- 証拠の種類（`[measured]`、`[code]`）
- 戻し方（push 前は workspace を捨てる。push 後は `jj revert` を ship する。URL が壊れたら `factory/rollback.sh dev`）
