import { describe, expect, it, vi } from "vitest";
import { demoMemoryPages } from "../demo-data";
import { scrub } from "../scrub";
import type { LlmClient, MemoryPage } from "../types";
import { createGates } from "./gates";

const pages = () => demoMemoryPages.map((page) => ({ ...page }));
const markdown = (claim: string) => [
  `## 症状\n[[stripe-idempotency]] ${claim} [c1]`,
  "## 原因\n[[payment-retries]] Cause. [c1]",
  "## 修正\n[[webhook-dedupe]] Fix. [c1]",
  "## アンチパターン\nAvoid this. [c1]",
].join("\n\n");
const distilled = (claim = "fails.") => JSON.stringify({
  markdown: markdown(claim), nodes: ["stripe-idempotency", "payment-retries", "webhook-dedupe"], citations: [{ id: "c1", source: "stripe-idempotency" }],
});
function fakeLlm(distillResponse = distilled()): LlmClient {
  return { complete: async ({ system, user }) => {
    if (system.startsWith("Classify")) {
      const input = JSON.parse(user) as Pick<MemoryPage, "id">[];
      return JSON.stringify(input.map(({ id }) => ({ id, class: demoMemoryPages.find((page) => page.id === id)?.class ?? "expertise" })));
    }
    return distillResponse;
  } };
}

// Fixtures are assembled at run time so no detector-shaped literal appears in the source.
const awsKey = "AKIA" + "6QZ8P3XY" + "7MNJKL4R";
// scrub() is not idempotent on these: the first pass leaves a text whose rescan still finds a secret.
const pem = "-----BEGIN " + "PRIVATE KEY-----" + "-----END " + "PRIVATE KEY-----";
const envPem = "TOKEN=" + pem + "I";
const hostTail = "d.local" + "-" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4";

describe("compile gates hardening", () => {
  it("accepts a high-entropy identifier without sending a redacted identifier to the classifier", async () => {
    const input = pages();
    input[0].id = "page-" + "1764914400123" + "-" + "a1b2c3d4e5";
    expect(scrub(input[0].id).report).toContainEqual({ kind: "SECRET", count: 1 });
    const complete = vi.fn(fakeLlm().complete);
    await createGates({ llm: { complete } }).run(input, {});
    expect(JSON.parse(complete.mock.calls[0][0].user)[0].id).toBe(input[0].id);
  });

  it.each(["", "a".repeat(65), "../page", "page with spaces", "host." + "local", awsKey, "gh" + "p_" + "a".repeat(36), `${btoa('{"alg":"HS256"}').replace(/=+$/, "")}.payload.signature`])("rejects unsafe page id", async (id) => {
    const input = pages();
    input[0].id = id;
    const complete = vi.fn(fakeLlm().complete);
    await expect(createGates({ llm: { complete } }).run(input, {})).rejects.toMatchObject({ message: "gate_failed", gate: "input" });
    expect(complete).not.toHaveBeenCalled();
  });

  it("accepts an identifier at the 64 character limit", async () => {
    const input = pages();
    input[0].id = "a".repeat(64);
    await expect(createGates({ llm: fakeLlm() }).run(input, {})).resolves.toBeDefined();
  });

  it("combines input and output scrub reports by kind", async () => {
    const input = pages();
    input[0].title = `title ${awsKey}`;
    input[0].markdown += ` ${awsKey}`;
    const pack = await createGates({ llm: fakeLlm(distilled(`output ${awsKey}`)) }).run(input, {}, undefined, `diff ${awsKey}`);
    expect(pack.scrub).toEqual([{ kind: "AWS_KEY", count: 4 }]);
    expect(pack.markdown).not.toContain(awsKey);
  });
  it("fixtures really leave a rescan hit (oracle: the real scrub)", () => {
    for (const text of [envPem, hostTail]) {
      const result = scrub(text);
      expect(result.report.length).toBeGreaterThan(0);
      expect(result.rescan).toBeGreaterThan(0);
    }
  });

  it("removes secrets from page titles before calling the LLM", async () => {
    const input = pages();
    input[0].title = `title ${awsKey}`;
    const complete = vi.fn(fakeLlm().complete);
    await createGates({ llm: { complete } }).run(input, {});
    const classifyInput = JSON.parse(complete.mock.calls[0][0].user) as { id: string; title: string }[];
    expect(classifyInput[0].title).toBe("title [REDACTED_AWS_KEY]");
    expect(complete.mock.calls[0][0].user).not.toContain(awsKey);
  });

  it("forwards the supplied session diff to distillation", async () => {
    const complete = vi.fn(fakeLlm().complete);
    await createGates({ llm: { complete } }).run(pages(), {}, undefined, "custom session diff 42");
    const distillInput = JSON.parse(complete.mock.calls[1][0].user) as { sessionDiff: string };
    expect(distillInput.sessionDiff).toBe("custom session diff 42");
  });

  it.each([
    ["page title", (input: MemoryPage[]) => { input[0].title = envPem; }, undefined],
    ["page markdown", (input: MemoryPage[]) => { input[0].markdown += `\n${hostTail}`; }, undefined],
    ["session diff", () => {}, `diff ${envPem}`],
  ])("fails closed when the %s still has a secret after scrubbing", async (_name, mutate, diff) => {
    const input = pages();
    mutate(input);
    const complete = vi.fn(fakeLlm().complete);
    await expect(createGates({ llm: { complete } }).run(input, {}, undefined, diff)).rejects.toMatchObject({ message: "gate_failed", gate: "input" });
    expect(complete).not.toHaveBeenCalled();
  });

  it("fails closed when the distilled markdown still has a secret after scrubbing (real scrub)", async () => {
    const sources: string[] = [];
    await expect(createGates({ llm: fakeLlm(distilled(hostTail)) }).run(pages(), {}, (_gate, source) => sources.push(source))).rejects.toMatchObject({ message: "gate_failed", gate: "scrub" });
    expect(sources).toEqual(["live", "live"]);
  });

  it.each(["ANTHROPIC_API_KEY", "OPENAI_API_KEY"])("removes %s from LLM input and the returned pack", async (keyName) => {
    const key = "key-" + "visible-" + "value";
    expect(scrub(key).text).toBe(key);
    const input = pages();
    input[0].markdown += `\n${key}`;
    const complete = vi.fn(fakeLlm(distilled(`leaks ${key}.`)).complete);
    const pack = await createGates({ llm: { complete } }).run(input, { [keyName]: key });
    expect(complete.mock.calls[0][0].user).not.toContain(key);
    expect(complete.mock.calls[0][0].user).toContain("[REDACTED]");
    expect(pack.markdown).not.toContain(key);
    expect(pack.markdown).toContain("leaks [REDACTED].");
  });

  it("removes the API key from the session diff sent to distillation", async () => {
    const key = "key-" + "visible-" + "value";
    const complete = vi.fn(fakeLlm().complete);
    await createGates({ llm: { complete } }).run(pages(), { ANTHROPIC_API_KEY: key }, undefined, `diff ${key}`);
    expect(complete.mock.calls[1][0].user).not.toContain(key);
  });
});
