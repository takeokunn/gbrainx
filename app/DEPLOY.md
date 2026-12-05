# LLM のデプロイ設定

OpenAI API を dev Worker で使うには、次のどちらかで `OPENAI_API_KEY` を登録します。キーの値をリポジトリに書かないでください。

- A: private-terraform で GitHub Actions secret `OPENAI_API_KEY` を作成します。デプロイ時に Worker secret に設定されます。
- B: リポジトリのルートで `pnpm exec wrangler secret put OPENAI_API_KEY --env dev` を実行し、プロンプトにキーを入力します。

A と B を併用すると、次回のデプロイで Actions secret の値が B で登録した Worker secret を上書きします。

任意の `OPENAI_MODEL` と `LLM_PROVIDER` は GitHub Actions variables または Worker secret に設定できます。デプロイはダッシュボードで設定した変数を上書きしますが、secret は保持します。最大出力トークン数とローカル開発の設定は[デプロイ手順](../DEPLOY.md#llm-の設定)を参照してください。
