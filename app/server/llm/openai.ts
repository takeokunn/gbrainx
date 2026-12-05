import type { LiveEnv, LlmClient } from "../types";

const MODEL = "gpt-6.2-sol";
const TIMEOUT_MS = 15_000;
const MIN_OUTPUT_TOKENS = 8192;

class IncompleteResponseError extends Error {}

export function createOpenAIClient(env: LiveEnv, fetchImpl: typeof fetch = fetch): LlmClient {
  return {
    async complete({ system, user, maxTokens = 4096 }) {
      if (!env.OPENAI_API_KEY) throw new Error("OpenAI API key is missing");
      const configuredTokens = env.OPENAI_MAX_OUTPUT_TOKENS;
      if (configuredTokens && (!/^[1-9][0-9]*$/.test(configuredTokens) || !Number.isSafeInteger(Number(configuredTokens)))) {
        throw new Error("Invalid OPENAI_MAX_OUTPUT_TOKENS");
      }
      const outputTokens = configuredTokens ? Number(configuredTokens) : Math.max(maxTokens, MIN_OUTPUT_TOKENS);

      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          (async () => {
            const response = await fetchImpl("https://api.openai.com/v1/responses", {
              method: "POST",
              headers: {
                authorization: `Bearer ${env.OPENAI_API_KEY}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model: env.OPENAI_MODEL || MODEL,
                instructions: system,
                input: user,
                max_output_tokens: outputTokens,
                reasoning: { effort: "low" },
                store: false,
              }),
              signal: controller.signal,
            });
            if (!response.ok) throw new Error("Request failed");
            const body: unknown = await response.json();
            if (body && typeof body === "object" && "status" in body && body.status === "incomplete") {
              const details = "incomplete_details" in body ? body.incomplete_details : null;
              const reason = details && typeof details === "object" && "reason" in details ? details.reason : null;
              const safeReason = reason === "max_output_tokens" || reason === "content_filter" || reason === "max_messages" || reason === "steered" ? reason : "unknown";
              throw new IncompleteResponseError(`OpenAI response incomplete: ${safeReason}`);
            }
            if (!body || typeof body !== "object" || !("status" in body) || body.status !== "completed" ||
                !("output" in body) || !Array.isArray(body.output)) throw new Error("Invalid response");
            const texts: string[] = [];
            for (const item of body.output as unknown[]) {
              if (!item || typeof item !== "object" || !("type" in item)) throw new Error("Invalid response");
              if (item.type === "reasoning") continue;
              if (item.type !== "message" || !("role" in item) || item.role !== "assistant" ||
                  !("content" in item) || !Array.isArray(item.content) || item.content.length === 0) {
                throw new Error("Invalid response");
              }
              for (const block of item.content as unknown[]) {
                if (!block || typeof block !== "object" || !("type" in block) || block.type !== "output_text" ||
                    !("text" in block) || typeof block.text !== "string") throw new Error("Invalid response");
                texts.push(block.text);
              }
            }
            const text = texts.join("");
            if (!text.trim()) throw new Error("Invalid response");
            return text;
          })(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(new Error("Request timed out"));
            }, TIMEOUT_MS);
          }),
        ]);
      } catch (error) {
        if (error instanceof IncompleteResponseError) throw error;
        throw new Error("OpenAI request failed");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
