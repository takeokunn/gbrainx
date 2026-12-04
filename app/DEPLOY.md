# デプロイ手順

## 環境と Worker

`app/wrangler.json` の `name` と `env` で Worker を分けます。`dev` は `c0mpiled15-dev`、`submission` は `c0mpiled15-submission` です。Worker 名を変える場合は `name` または各環境の `name` を変更し、Terraform の管理設定とも整合させてください。公開 URL はデプロイ時に表示されます。

Cloudflare Vite plugin はビルド時の `CLOUDFLARE_ENV` を使います。環境を変更するときは必ずビルドし直してください。`vars` や bindings は環境ごとに設定します。

## 手元からデプロイ

Node.js 22 と npm、Cloudflare の認証を用意し、リポジトリのルートから実行します。

```sh
cd app
npm ci
npm run typecheck
CLOUDFLARE_ENV=dev npm run build
CLOUDFLARE_ENV=dev npm run deploy
```

提出用には両方の `dev` を `submission` に変更します。表示された URL へ `curl -sI URL` と `curl -s URL` でアクセスし、HTTP 200 とページ内容を確認します。

## GitHub Actions の切り替え

`.github/workflows/deploy.yml` は `main` への `app/` の変更を検出し、選択した環境をビルドしてデプロイします。手動実行もできます。変数が未設定の間はデプロイを実行しません。

1. デプロイ元のリポジトリに `app/` と `.github/workflows/deploy.yml` を置きます。
2. そのリポジトリの Settings → Secrets and variables → Actions で、Secrets に `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を登録します。API トークンには対象アカウントの Workers 編集権限を付けます。
3. 同じ画面の Variables に `CLOUDFLARE_ENV` を登録します。private 側では `dev`、提出用では `submission` にします。Worker 名は `app/wrangler.json` で設定します。
4. `app/` の変更を `main` に push するか、Actions から Deploy Worker を手動実行します。実行ログに表示された URL の HTTP 応答とページ内容を確認します。

提出用へ切り替える際は、private 側の自動デプロイを止めるなら private 側の `CLOUDFLARE_ENV` 変数を削除します。提出用リポジトリには改めて secrets と変数を登録します。リポジトリ名の変更は workflow の編集を必要としません。
