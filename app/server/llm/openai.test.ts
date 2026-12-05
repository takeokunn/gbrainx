import { afterEach, describe, expect, it, vi } from "vitest";
import { parseJsonResponse } from "./anthropic";
import { createOpenAIClient } from "./openai";

const key = ["example", "credential"].join("-");
const input = { system: "system", user: "user", maxTokens: 123 };
const response = (text: string) => Response.json({
  status: "completed",
  output: [{ type: "reasoning" }, { type: "message", role: "assistant", content: [{ type: "output_text", text }] }],
});

afterEach(() => vi.useRealTimers());

describe("createOpenAIClient", () => {
  it("sends the Responses request without the key in its body and returns fenced JSON", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response('```json\n{"ok":true}\n```'));
    const text = await createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete(input);
    expect(parseJsonResponse(text)).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.headers).toEqual({ authorization: `Bearer ${key}`, "content-type": "application/json" });
    expect(String(init?.body)).not.toContain(key);
    expect(JSON.parse(String(init?.body))).toEqual({ model: "gpt-6.2-sol", instructions: "system", input: "user", max_output_tokens: 8192, reasoning: { effort: "low" }, store: false });
  });

  it("uses the configured model", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response("{}"));
    await createOpenAIClient({ OPENAI_API_KEY: key, OPENAI_MODEL: "custom-model" }, fetchImpl).complete(input);
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).model).toBe("custom-model");
  });

  it("uses the default model for an empty model override", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response("{}"));
    await createOpenAIClient({ OPENAI_API_KEY: key, OPENAI_MODEL: "" }, fetchImpl).complete(input);
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).model).toBe("gpt-6.2-sol");
  });

  it("allows an explicit output budget and preserves larger caller budgets by default", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => response("{}"));
    await createOpenAIClient({ OPENAI_API_KEY: key, OPENAI_MAX_OUTPUT_TOKENS: "9000" }, fetchImpl).complete(input);
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).max_output_tokens).toBe(9000);
    await createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete({ ...input, maxTokens: 10000 });
    expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body)).max_output_tokens).toBe(10000);
  });

  it.each(["0", "-1", "1.5", "NaN", "9007199254740992"])('rejects invalid output budget "%s"', async (budget) => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(createOpenAIClient({ OPENAI_API_KEY: key, OPENAI_MAX_OUTPUT_TOKENS: budget }, fetchImpl).complete(input))
      .rejects.toThrow("Invalid OPENAI_MAX_OUTPUT_TOKENS");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects without a key before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(createOpenAIClient({}, fetchImpl).complete(input)).rejects.toThrow("OpenAI API key is missing");
    await expect(createOpenAIClient({ OPENAI_API_KEY: "" }, fetchImpl).complete(input)).rejects.toThrow("OpenAI API key is missing");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    () => new Response(key, { status: 500 }),
    () => Response.json({ error: key }, { status: 500 }),
    () => new Response("invalid JSON"),
    () => Response.json({ status: "failed", error: key }),
    () => Response.json({ status: "completed", output: [] }),
    () => Response.json({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "refusal", refusal: key }] }] }),
    () => Response.json({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: 3 }] }] }),
    () => response(" "),
  ])("rejects HTTP errors and malformed bodies without exposing the key", async (makeResponse) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(makeResponse());
    await expect(createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete(input)).rejects.toEqual(new Error("OpenAI request failed"));
  });

  it.each([
    ["max_output_tokens", "max_output_tokens"],
    ["content_filter", "content_filter"],
    [key, "unknown"],
    [null, "unknown"],
  ])("reports incomplete response reason safely", async (reason, expected) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      status: "incomplete", incomplete_details: { reason }, output: [{ secret: key }],
    }));
    await expect(createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete(input))
      .rejects.toEqual(new Error(`OpenAI response incomplete: ${expected}`));
  });

  it("redacts network error details", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error(key));
    await expect(createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete(input)).rejects.toEqual(new Error("OpenAI request failed"));
  });

  it("aborts and rejects after 15 seconds even if fetch does not settle", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(() => new Promise(() => {}));
    const pending = createOpenAIClient({ OPENAI_API_KEY: key }, fetchImpl).complete(input);
    const rejected = expect(pending).rejects.toEqual(new Error("OpenAI request failed"));
    const signal = fetchImpl.mock.calls[0][1]?.signal;
    await vi.advanceTimersByTimeAsync(15_000);
    await rejected;
    expect(signal?.aborted).toBe(true);
  });
});
