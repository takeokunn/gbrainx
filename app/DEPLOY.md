# デプロイ

`CLOUDFLARE_ENV=dev` は `c0mpiled15-dev` に対応します。手元からデプロイするときは `app/` で実行します。

```sh
CLOUDFLARE_ENV=dev npm run build
CLOUDFLARE_ENV=dev npm run deploy
```

`.github/workflows/deploy.yml` は `main` への `app/` の変更で実行されます。リポジトリの変数 `CLOUDFLARE_ENV` に `dev` を設定し、secrets `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を登録してください。変数が未設定の場合、デプロイはスキップされます。
