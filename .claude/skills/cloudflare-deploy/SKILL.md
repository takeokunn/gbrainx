---
name: cloudflare-deploy
description: Cloudflare Workers で動くアプリの形、使う製品とその理由、無料枠の上限、wrangler の使い方、preview、当日の落とし穴、操作者が事前に手作業ですること。app/ を実装する agent、ship とデプロイを担う lead、/publish が読む
---

# cloudflare-deploy

デプロイの仕組み（`wrangler` の設定、環境分け、GitHub Actions、secret の名前）は `app/DEPLOY.md` に書かれている。この skill は製品の選択、上限、落とし穴を定める。`app/DEPLOY.md` と食い違ったら `app/DEPLOY.md` に従い、食い違いを `factory/DECISIONS.md` に書く。

タグのない事実は 2026-12-05 に Cloudflare の公式文書で確かめた [確認済]。数値は文書の要約から取ったもので、原文と一字一句は照合していない。

## アプリの形

- `app/` は React Router のアプリで、Cloudflare Workers で動く。設定は `app/wrangler.json` にあり、環境 `dev` は Worker `c0mpiled15-dev`、環境 `submission` は Worker `c0mpiled15-submission` にデプロイする [確認済: `app/DEPLOY.md`]。
- 環境はビルドのときの `CLOUDFLARE_ENV` で決まる。環境を変えたら必ずビルドし直す [確認済: `app/DEPLOY.md`]。
- `npm --prefix app run typecheck` と `CLOUDFLARE_ENV=dev npm --prefix app run build` が通る状態を保つ。GitHub Actions のデプロイも `npm ci` のあとに同じ 2 つを実行するので [確認済: `.github/workflows/deploy.yml`]、通らない変更は `factory-core` の正しさゲート 2 で落とす。ローカル起動は `npm --prefix app run dev` [確認済: `app/package.json`]。
- `app/package.json` に `test` のスクリプトはまだない [確認済]。`factory/verify.sh` は `npm test` が失敗すると単体テストの失敗として数えるので、工場の最初の周で builder が足す。
- `compatibility_date` は 2025-10-08 で、`nodejs_compat` を指定している [確認済: `app/wrangler.json`]。指定を外さない。
- 1 回の要求の CPU 時間は無料枠で 10 ms まで。重い計算（大きな PDF の解析、全件の走査）は要求の中でしない。
- 秘密の値はコードにも `wrangler` の設定ファイルにも書かない。本番の値は人が登録する。

## 使う製品

| 製品 | 使うか | 理由 |
| --- | --- | --- |
| Workers（静的アセットつき） | 使う | Cloudflare は新しい静的サイトとフルスタックのアプリに Workers を勧めている。画面と API を 1 つの Worker で配れる |
| D1 | 永続化が要るときだけ使う | SQLite の形で、審査の操作（申請の保存、履歴）に足りる。無料枠で 1 日 10 万行の書き込み |
| KV | 使わない（設定値の配布が要るときだけ） | 1 日の書き込みが 1,000 回までで、デモの操作で尽きうる |
| Workers AI | プロダクトが推論を必要とするときだけ使う | 無料枠は 1 日 10,000 Neurons。ローカル開発でも課金の対象になる |
| AI Gateway | 外部の LLM API を呼ぶときだけ使う | 解析、キャッシュ、レート制限が無料。ログの保存期間は無料枠の記載がない |
| R2 | 使わない（ファイルの保存が要るときだけ） | 上限を超えると課金される。デモに大きなファイルは要らない |
| Durable Objects | 使わない | これを含む Worker には preview の URL が作られない |
| Pages | 使わない | Cloudflare が新しいアプリには Workers を勧めている。2 つの仕組みを並べると手順が増える |

## 無料枠の上限

| 製品 | 上限 | 超えたとき | 出典 |
| --- | --- | --- | --- |
| Workers | 1 日 100,000 要求（UTC 0 時に戻る）、CPU 10 ms／要求、メモリ 128 MB、外部への要求 50／要求、アカウントあたり Worker 100 個、静的アセット 20,000 ファイル・1 ファイル 25 MiB | エラー 1027 を返す。課金はない | https://developers.cloudflare.com/workers/platform/limits/ |
| D1 | データベース 10 個、1 個 500 MB、合計 5 GB、1 日 500 万行の読み取りと 10 万行の書き込み | API がエラーを返す | https://developers.cloudflare.com/d1/platform/limits/ |
| KV | 1 日 10 万回の読み取り、書き込み・削除・一覧は各 1,000 回、1 GB | その種類の操作がエラーになる | https://developers.cloudflare.com/kv/platform/pricing/ |
| Workers AI | 1 日 10,000 Neurons | エラーになる | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| API 全体 | 利用者ごとに 5 分で 1,200 要求 | 5 分間すべて拒否され、HTTP 429 を返す | https://developers.cloudflare.com/fundamentals/api/reference/limits/ |

- デプロイを繰り返すループを agent に組ませない。API の上限に当たると 5 分止まる [推測: デプロイ専用の上限は文書にない]。

## wrangler

`wrangler` は v4 で、`npx wrangler` で使う（操作者の Mac には入っていない）。

| コマンド | 用途 | 承認 |
| --- | --- | --- |
| `npx wrangler whoami`、`npx wrangler deployments list`、`npx wrangler versions list` | ログインの状態、デプロイと版の一覧を見る | 要らない（`settings.json` の `allow`） |
| `npx wrangler deploy` | 本番に出す。`--dry-run` で中身だけ確かめる。通常のデプロイは `ship.sh` で `main` に push し、GitHub Actions に任せる | `ask`（`settings.json`） |
| `npx wrangler versions upload --preview-alias <alias>` | 本番に出さずに版を作り、preview の URL を得る | `ask`（URL は誰でも開ける） |
| `npx wrangler d1 migrations apply <DB> --local` または `--remote` | D1 の移行。`--local` か `--remote` を必ず書く | `--remote` は `ask` |
| `bash factory/rollback.sh <dev\|submission>` | 中で `wrangler rollback [<VERSION_ID>] --name <worker> --message <msg>` を実行し、直前の版に戻す。`--message` を付けると対話の確認が出ない。`VERSION_ID` を省くと、最新の 1 つ前にアップロードした版に戻る。すぐ反映される [確認済: https://developers.cloudflare.com/workers/wrangler/commands/workers/ , 2026-12-05] | `dev` は要らない。`submission` は `ask` で、人が確かめる |
| `npx wrangler login`、`npx wrangler secret …` | ログインと秘密の値 | agent は使わない（`settings.json` で拒否）。人が行う |

- 認証の優先順は環境変数 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_API_KEY` と `CLOUDFLARE_EMAIL` の組、`wrangler login` の OAuth の順。環境変数があると OAuth のログインより優先される。
- 実際のコマンドと環境の名前は `app/DEPLOY.md` に従う。手元からのデプロイは `cd app && CLOUDFLARE_ENV=<環境> npm run build && CLOUDFLARE_ENV=<環境> npm run deploy` の形で、`factory/profile.json` の `deploy.command` には `dev` の形を写してある。

## preview

- `wrangler versions upload` が返す URL は `<版の接頭辞>-<Worker 名>.<サブドメイン>.workers.dev`。`--preview-alias` を付けると接頭辞が別名になる。
- preview の URL は Cloudflare Access で守らない限り誰でも開ける。
- preview は本番と同じ D1 や KV を使う。preview で書いたデータは本番のデータになる。
- workers.dev を切った Worker には preview の URL が作られない（`preview_urls` で上書きしない限り）。

## 当日の落とし穴

| 落とし穴 | 対処 |
| --- | --- |
| workers.dev のサブドメインがないと、初回の `wrangler deploy` が対話で登録を求める。`claude -p` の中では答えられない | 操作者が事前にダッシュボードで登録する |
| 初回のデプロイ直後に 523 が返ることがある（1 分ほどで直る） | `publish/smoke.sh` が失敗したら 1 分待ってから 1 回だけやり直す |
| `wrangler d1 execute` と `migrations apply` は、フラグがないと本番のデータベースを触るおそれがある（文書の記述が食い違う） | `--local` か `--remote` を必ず書く |
| 公開 URL にアカウントのサブドメインが出る | 個人の名前が入るなら、操作者が P0 で決める（`publish-submission`） |
| 本番へデプロイする repo が 2 つあると、後からの方が上書きする | 切り替えのあとは public repo だけがデプロイする（`publish-submission` の P5） |
| エラー 1027 は無料枠の 1 日の上限、1102 は CPU かメモリの超過、10021 はデプロイの検証の失敗（起動 1 秒の超過を含む） | 1027 なら UTC 0 時（日本時間 9 時）まで戻らないので、デモは録画で見せる |

## 操作者が事前に手作業ですること

agent はこの節の操作をしない。認証と課金に関わるため。

1. Cloudflare のアカウントを用意し、ダッシュボードで workers.dev のサブドメインを登録する。サブドメインは公開 URL に出る。
2. 手元の端末で `npx wrangler login` を実行し、`npx wrangler whoami` で確かめる。ブラウザのない端末なら `npx wrangler login --device` を使う。
3. GitHub Actions などから自動でデプロイするなら、アカウント単位の API トークンを作る。テンプレート「Edit Cloudflare Workers」で Workers のスクリプト、KV、R2、Tail、ルートの権限が付く。D1 を使うなら「D1 Edit」を足す [推測: 権限の一覧から導いた。`wrangler deploy` に要る権限の一覧は文書にない]。トークンの対象は 1 アカウントに絞る。
4. トークンとアカウント ID は、`app/DEPLOY.md` に書かれた secret の名前で public repo に登録する（`publish-submission` の P2）。repo に書かない。
5. 独自ドメインは使わない。使うなら、そのドメインのゾーンが Cloudflare で有効になっている必要がある。

## Terraform で管理するかどうか

操作者の手元にある別の repo（private-terraform。この repo からは読めない）の `projects/cloudflare` は、Worker のスクリプトを GitHub Release から取り、DNS、KV、D1、cron、workers.dev のサブドメインを管理している [確認済: 読み取りのみ]。

| 案 | 良い点 | 困る点 |
| --- | --- | --- |
| A: 当日は `wrangler` でデプロイし、Terraform は使わない（推奨） | `app/DEPLOY.md` の手順 1 つで済む。デプロイが数十秒で終わる | 設定がコードとして残らない |
| B: Worker を Terraform で管理する | 変更が plan で見える。アカウント全体の設定と同じ場所で管理できる | Release を作ってから apply するまで、1 回に数分かかる。`wrangler deploy` と同じ Worker を触ると、後からの方が上書きする |
| C: アカウント単位の設定（サブドメイン、D1 の作成）だけを事前に Terraform で作る | 当日に作る手順が減る | 前日までに apply が要る。ID を `app/` の設定に写す必要がある |

- 当日は A にする。B と C を選ぶなら操作者が決める。ID、ゾーン名、ドメイン名をこの repo に写さない。
