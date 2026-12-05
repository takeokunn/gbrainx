import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveEnv } from "../types";
import { selectLlmClient } from "./gates";

const key = ["example", "credential"].join("-");
const input = { system: "system", user: "user" };

afterEach(() => vi.restoreAllMocks());

describe("LLM provider selection", () => {
  it.each([
    [{ ANTHROPIC_API_KEY: key, OPENAI_API_KEY: key }, "anthropic.com"],
    [{ OPENAI_API_KEY: key }, "openai.com"],
    [{ ANTHROPIC_API_KEY: "", OPENAI_API_KEY: key }, "openai.com"],
    [{ LLM_PROVIDER: "", ANTHROPIC_API_KEY: key, OPENAI_API_KEY: key }, "anthropic.com"],
    [{ LLM_PROVIDER: "", OPENAI_API_KEY: key }, "openai.com"],
    [{ LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: key, OPENAI_API_KEY: key }, "anthropic.com"],
    [{ LLM_PROVIDER: "openai", ANTHROPIC_API_KEY: key, OPENAI_API_KEY: key }, "openai.com"],
  ] satisfies [LiveEnv, string][])("chooses the configured or preferred provider", async (env, domain) => {
    const fetchImpl = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 500 }));
    await expect(selectLlmClient(env).complete(input)).rejects.toThrow();
    expect(String(fetchImpl.mock.calls[0][0])).toContain(domain);
  });

  it.each([
    [{}, "Mock"],
    [{ LLM_PROVIDER: "openai", ANTHROPIC_API_KEY: key }, "OpenAI API key is missing"],
    [{ LLM_PROVIDER: "anthropic", OPENAI_API_KEY: key }, "Anthropic API key is missing"],
  ] satisfies [LiveEnv, string][])("does not choose another provider when no selected key exists", async (env, error) => {
    const fetchImpl = vi.spyOn(globalThis, "fetch");
    await expect(selectLlmClient(env).complete(input)).rejects.toThrow(error);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("uses mock and logs no secret for an invalid provider", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchImpl = vi.spyOn(globalThis, "fetch");
    const env = { LLM_PROVIDER: key, ANTHROPIC_API_KEY: key, OPENAI_API_KEY: key } as unknown as LiveEnv;
    await expect(selectLlmClient(env).complete(input)).rejects.toThrow("Mock");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(key);
  });

  it.each(["OpenAI", "ANTHROPIC"])("rejects case variants of the provider", async (provider) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchImpl = vi.spyOn(globalThis, "fetch");
    const env = { LLM_PROVIDER: provider, OPENAI_API_KEY: key } as unknown as LiveEnv;
    await expect(selectLlmClient(env).complete(input)).rejects.toThrow("Mock");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(key);
  });
});
