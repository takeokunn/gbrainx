# デプロイ

`app/wrangler.json` の `dev` は `c0mpiled15-dev`、`submission` は `c0mpiled15-submission` に対応します。Worker 名を変更する場合は Terraform の管理設定とも整合させてください。

## 手元から

リポジトリのルートから実行します。環境を切り替えるときはビルドし直してください。

```sh
cd app
CLOUDFLARE_ENV=dev npm run build
CLOUDFLARE_ENV=dev npm run deploy
```

提出用は両方の `dev` を `submission` に変更します。表示された URL に `curl -sI URL` と `curl -s URL` でアクセスし、HTTP 200 とページ内容を確認します。

## GitHub Actions

`.github/workflows/deploy.yml` は `main` に push された `app/` の変更をデプロイします。手動実行もできます。設定先のリポジトリで次を登録してください。

- Secrets: `CLOUDFLARE_API_TOKEN`（対象アカウントの Workers 編集権限）、`CLOUDFLARE_ACCOUNT_ID`
- Variable: `CLOUDFLARE_ENV`。private 側は `dev`、提出用は `submission`

変数が未設定の場合はデプロイをスキップします。提出用リポジトリに `app/` と `.github/workflows/deploy.yml` を置き、secrets と変数を登録してください。private 側の自動デプロイを止める場合は、そのリポジトリの `CLOUDFLARE_ENV` を削除します。Worker 名は `app/wrangler.json` で変更します。
