# Deployment

`CLOUDFLARE_ENV=dev` corresponds to `c0mpiled15-dev`. Run the commands from the repository root.

```sh
CLOUDFLARE_ENV=dev pnpm build
CLOUDFLARE_ENV=dev pnpm run deploy
```

`.github/workflows/deploy.yml` runs when application changes reach `main`. Set the repository variable `CLOUDFLARE_ENV` to `dev` and register the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Deployment is skipped if the variable is unset.

## LLM configuration

To use OpenAI in the dev Worker, register `OPENAI_API_KEY` using one of the following methods.

### A. Register through GitHub Actions

1. Follow the private-terraform instructions to add the key to a file encrypted with sops. Use the naming and structure conventions in private-terraform.
2. Follow the private-terraform instructions to create the GitHub Actions secret `OPENAI_API_KEY`. You can also set the optional `OPENAI_MODEL` and `LLM_PROVIDER` as Actions variables.
3. The next GitHub Actions deployment applies the secret and optional variables to the dev Worker.

`deploy.yml` passes configured Actions variables with `--var`. Deployment stops if secret registration fails.

### B. Register directly on the Worker

Run the following command from the repository root and enter the key at the prompt.

```sh
pnpm exec wrangler secret put OPENAI_API_KEY --env dev
```

If you use both A and B, the next Actions deployment overwrites the Worker secret from B with the value from A. `wrangler deploy` preserves existing secrets, but deploying a variable with the same name replaces the secret ([Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/), [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/), checked 2026-12-05).

`LLM_PROVIDER` and `OPENAI_MODEL` are optional. Set `LLM_PROVIDER` to `openai` or `anthropic`. If it is unset, the application uses the first available key in this order: `ANTHROPIC_API_KEY`, then `OPENAI_API_KEY`. If neither key is available, it uses mock. If both keys are available and you want OpenAI, set `LLM_PROVIDER` to `openai`. `OPENAI_MODEL` overrides the OpenAI model ID. Set these as Actions variables or with `pnpm exec wrangler secret put <name> --env dev`. Since `deploy.yml` does not specify `--keep-vars`, the next deployment overwrites variables configured in the dashboard. Deployment does not delete secrets.

You can override the maximum number of OpenAI output tokens with `OPENAI_MAX_OUTPUT_TOKENS`. Set it on the dev Worker with `pnpm exec wrangler secret put OPENAI_MAX_OUTPUT_TOKENS --env dev`.

For local development, create `.dev.vars` in the repository root and set the required names in `name=value` format. Enter values in the empty fields below. To use an optional setting, uncomment it and enter a value. If you do not use `LLM_PROVIDER`, leave its line commented out. Do not commit this file.

```dotenv
OPENAI_API_KEY=
# OPENAI_MODEL=
# OPENAI_MAX_OUTPUT_TOKENS=
# LLM_PROVIDER=
```
