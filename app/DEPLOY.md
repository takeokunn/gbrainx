# LLM deployment configuration

To use the OpenAI API in the dev Worker, register `OPENAI_API_KEY` using one of the following methods. Do not write the key value to the repository.

- A: Create the GitHub Actions secret `OPENAI_API_KEY` with private-terraform. It is set as a Worker secret during deployment.
- B: Run `pnpm exec wrangler secret put OPENAI_API_KEY --env dev` from the repository root and enter the key at the prompt.

If you use both A and B, the next deployment overwrites the Worker secret registered through B with the Actions secret value.

You can set the optional `OPENAI_MODEL` and `LLM_PROVIDER` as GitHub Actions variables or Worker secrets. Deployment overwrites variables configured in the dashboard but preserves secrets. For maximum output tokens and local development settings, see the [deployment instructions](../DEPLOY.md#llm-configuration).
