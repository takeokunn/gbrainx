import type { LiveEnv, LlmClient } from "../types";

const MODEL = "claude-sonnet-5-5";
const TIMEOUT_MS = 15_000;

export function parseJsonResponse(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:[a-zA-Z0-9_+-]+)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/.exec(trimmed);
  return JSON.parse(fenced ? fenced[1] : trimmed);
}

export function createAnthropicClient(env: LiveEnv, fetchImpl: typeof fetch = fetch): LlmClient {
  return {
    async complete({ system, user, maxTokens = 4096 }) {
      if (!env.ANTHROPIC_API_KEY) throw new Error("Anthropic API key is missing");

      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          (async () => {
            const response = await fetchImpl("https://api.anthropic.com/v1/messages", {
              method: "POST",
              headers: {
                "x-api-key": env.ANTHROPIC_API_KEY!,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model: MODEL,
                max_tokens: maxTokens,
                system,
                messages: [{ role: "user", content: user }],
              }),
              signal: controller.signal,
            });
            if (!response.ok) throw new Error("Request failed");
            const body: unknown = await response.json();
            if (typeof body !== "object" || body === null || !("content" in body) ||
                !Array.isArray(body.content) || body.content.length === 0 ||
                !body.content.every((block: unknown) =>
                  typeof block === "object" && block !== null && "type" in block &&
                  block.type === "text" && "text" in block && typeof block.text === "string")) {
              throw new Error("Invalid response");
            }
            const text = body.content.map((block: { text: string }) => block.text).join("");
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
      } catch {
        throw new Error("Anthropic request failed");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
