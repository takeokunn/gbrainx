import { afterEach, describe, expect, it, vi } from "vitest";
import { createAnthropicClient } from "./anthropic";

const fakeKey = ["demo", "key"].join("-");
const input = { system: "system prompt", user: "user prompt", maxTokens: 123 };

afterEach(() => vi.useRealTimers());

describe("createAnthropicClient", () => {
  it("sends a Messages request and returns its text", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ content: [{ type: "text", text: "hello" }, { type: "text", text: " world" }] }),
    );
    const result = await createAnthropicClient({ ANTHROPIC_API_KEY: fakeKey }, fetchImpl).complete(input);
    expect(result).toBe("hello world");
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "x-api-key": fakeKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "claude-sonnet-5-5",
      max_tokens: 123,
      system: input.system,
      messages: [{ role: "user", content: input.user }],
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects without a key before making a request", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(createAnthropicClient({}, fetchImpl).complete(input)).rejects.toEqual(new Error("Anthropic API key is missing"));
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    new Response("error", { status: 500 }),
    Response.json({ content: [{ type: "text", text: "valid" }] }, { status: 500 }),
    new Response("invalid JSON"),
    Response.json({ content: [] }),
    Response.json({ content: [{ type: "text", text: 3 }] }),
    Response.json({ content: [{ type: "text", text: " " }] }),
  ])("rejects unsuccessful or malformed responses", async (response) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);
    await expect(createAnthropicClient({ ANTHROPIC_API_KEY: fakeKey }, fetchImpl).complete(input)).rejects.toEqual(new Error("Anthropic request failed"));
  });

  it("does not expose a key in network errors", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error(fakeKey));
    await expect(createAnthropicClient({ ANTHROPIC_API_KEY: fakeKey }, fetchImpl).complete(input))
      .rejects.toEqual(new Error("Anthropic request failed"));
  });

  it("aborts and rejects after 15 seconds even when fetch does not settle", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(() => new Promise(() => {}));
    const pending = createAnthropicClient({ ANTHROPIC_API_KEY: fakeKey }, fetchImpl).complete(input);
    const rejected = expect(pending).rejects.toEqual(new Error("Anthropic request failed"));
    const signal = fetchImpl.mock.calls[0][1]?.signal;
    await vi.advanceTimersByTimeAsync(15_000);
    await rejected;
    expect(signal?.aborted).toBe(true);
  });
});
