# デプロイ

`CLOUDFLARE_ENV=dev` は `c0mpiled15-dev` に対応します。repo のルートで実行します。

```sh
CLOUDFLARE_ENV=dev pnpm build
CLOUDFLARE_ENV=dev pnpm run deploy
```

`.github/workflows/deploy.yml` は `main` へのアプリの変更で実行されます。リポジトリの変数 `CLOUDFLARE_ENV` に `dev` を設定し、secrets `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を登録してください。変数が未設定の場合、デプロイはスキップされます。

## LLM の設定

dev Worker で OpenAI を使うには、次のいずれかの方法で `OPENAI_API_KEY` を登録します。

### A. GitHub Actions から登録

1. private-terraform の手順に従い、sops で暗号化されたファイルにキーを追加します。名前と構造は private-terraform 側の規則に合わせてください。
2. HCP Terraform の `github` workspace で apply し、GitHub Actions secret `OPENAI_API_KEY` を作成します。任意の `OPENAI_MODEL` と `LLM_PROVIDER` は `github_actions_variable` として設定します。
3. 次回の GitHub Actions デプロイで、secret と任意の変数が dev Worker に反映されます。

`deploy.yml` は任意の Actions variable が設定されている場合だけ `--var` で渡し、Worker にも設定がない場合はアプリの既定値を使います。

### B. Worker に直接登録

リポジトリのルートで次のコマンドを実行し、プロンプトにキーを入力してください。

```sh
pnpm exec wrangler secret put OPENAI_API_KEY --env dev
```

A と B を併用すると、次回の Actions デプロイで A の値が B の Worker secret を上書きします。`wrangler deploy` は既存の secret を保持しますが、同名の変数をデプロイすると secret が置き換わります（[Wrangler コマンド](https://developers.cloudflare.com/workers/wrangler/commands/workers/)、[Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)、2026-12-05 確認）。

`LLM_PROVIDER` と `OPENAI_MODEL` は任意です。`LLM_PROVIDER` に `openai` または `anthropic` を指定できます。未指定の場合、`ANTHROPIC_API_KEY`、`OPENAI_API_KEY` の順に存在するキーを使い、どちらもなければ mock を使います。両方のキーがあり OpenAI を選ぶ場合は `LLM_PROVIDER` に `openai` を指定してください。`OPENAI_MODEL` は OpenAI のモデル ID を上書きします。これらは dev 環境の Worker 変数または `pnpm exec wrangler secret put <名前> --env dev` で設定できます。

ローカル開発では、リポジトリのルートに `.dev.vars` を作り、必要な名前を `名前=値` の形式で設定します。以下の空欄に値を入力し、任意の設定を使う場合はコメントを外して値を入力してください。`LLM_PROVIDER` を使わない場合は行をコメントのままにします。このファイルはコミットしないでください。

```dotenv
OPENAI_API_KEY=
# OPENAI_MODEL=
# LLM_PROVIDER=
```
