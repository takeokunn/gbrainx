import { afterEach, describe, expect, it, vi } from "vitest";
import { FACTORY_TIMELINE_MS } from "../../demo/model";
import { demoMemoryPages, DEMO_AWS_KEY } from "../demo-data";
import type { LlmClient, MemoryPage } from "../types";
import { createGates } from "./gates";
import { createApi } from "./handler";

const pages = () => demoMemoryPages.map((page) => ({ ...page }));
const markdown = (claim: string) => [
  `## 症状\n[[stripe-idempotency]] ${claim} [c1]`,
  "## 原因\n[[webhook-dedupe]] Cause. [c1]",
  "## 修正\n[[payment-retries]] Fix. [c1]",
  "## アンチパターン\nAvoid this. [c1]",
].join("\n\n");
const distilled = (claim = "fails.") => JSON.stringify({
  markdown: markdown(claim), nodes: ["stripe-idempotency", "webhook-dedupe", "payment-retries"], citations: [{ id: "c1", source: "stripe-idempotency" }],
});

function fakeLlm(distillResponse: string | Error = distilled()): LlmClient {
  return { complete: async ({ system, user }) => {
    if (system.startsWith("Classify")) {
      const input = JSON.parse(user) as Pick<MemoryPage, "id">[];
      return JSON.stringify(input.map(({ id }) => ({ id, class: demoMemoryPages.find((page) => page.id === id)?.class ?? "expertise" })));
    }
    if (distillResponse instanceof Error) throw distillResponse;
    return distillResponse;
  } };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("compile gates", () => {
  it("removes secrets from page and session data before calling the LLM", async () => {
    const input = pages();
    input.find((page) => page.id === "stripe-idempotency")!.markdown += `\n${DEMO_AWS_KEY}`;
    const sessionSecret = "AKIA" + "6QZ8P3XY" + "7MNJKL4R";
    const complete = vi.fn(fakeLlm().complete);
    await createGates({ llm: { complete } }).run(input, {}, undefined, `diff ${sessionSecret}`);
    expect(complete).toHaveBeenCalledTimes(2);
    const prompts = complete.mock.calls.map(([request]) => request.user);
    expect(prompts[0]).not.toContain(DEMO_AWS_KEY);
    expect(prompts[1]).not.toContain(DEMO_AWS_KEY);
    expect(prompts[1]).not.toContain(sessionSecret);
    expect(prompts[0]).toContain("[REDACTED_AWS_KEY]");
    expect(prompts[1]).toContain("[REDACTED_AWS_KEY]");
  });

  it("rejects a page identifier containing a secret before calling the LLM", async () => {
    const input = pages();
    input[0].id = DEMO_AWS_KEY;
    const complete = vi.fn(fakeLlm().complete);
    await expect(createGates({ llm: { complete } }).run(input)).rejects.toThrow("gate_failed");
    expect(complete).not.toHaveBeenCalled();
  });

  it("removes secrets from citation identifiers before returning the pack", async () => {
    const citationId = "AKIA" + "6QZ8P3XY" + "7MNJKL4R";
    const markdown = ["症状", "原因", "修正", "アンチパターン"]
      .map((heading) => `## ${heading}\n[[stripe-idempotency]] [[webhook-dedupe]] [[payment-retries]] claim. [${citationId}]`).join("\n\n");
    const response = JSON.stringify({ markdown, nodes: ["stripe-idempotency", "webhook-dedupe", "payment-retries"], citations: [{ id: citationId, source: "stripe-idempotency" }] });
    const pack = await createGates({ llm: fakeLlm(response) }).run(pages());
    expect(pack.nodes).toEqual(["stripe-idempotency", "webhook-dedupe", "payment-retries"]);
    expect(pack.citations).toEqual([{ id: "[REDACTED_AWS_KEY]", source: "stripe-idempotency" }]);
    expect(JSON.stringify(pack)).not.toContain(DEMO_AWS_KEY);
    expect(JSON.stringify(pack)).not.toContain(citationId);
  });

  it("rejects a secret as an unknown node before returning the pack", async () => {
    const response = JSON.stringify({
      markdown: markdown(`[[${DEMO_AWS_KEY}]] claim.`),
      nodes: [DEMO_AWS_KEY, "webhook-dedupe", "payment-retries"],
      citations: [{ id: "c1", source: "stripe-idempotency" }],
    });
    const sources: string[] = [];
    const pack = await createGates({ llm: fakeLlm(response) }).run(pages(), {}, (_gate, source) => sources.push(source));
    expect(sources[1]).toBe("mock");
    expect(JSON.stringify(pack)).not.toContain(DEMO_AWS_KEY);
  });

  it("uses the kept pages, strips secrets, and retains the report and live sources", async () => {
    const input = pages();
    input.find((page) => page.id === "acme-checkout")!.keep = true;
    const complete = vi.fn(fakeLlm(distilled(`contains ${DEMO_AWS_KEY}.`)).complete);
    const sources: string[] = [];
    const pack = await createGates({ llm: { complete } }).run(input, {}, (_gate, source) => sources.push(source));
    const distillInput = JSON.parse(complete.mock.calls[1][0].user) as { pages: MemoryPage[]; sessionDiff: string };
    expect(distillInput.pages.map((page) => page.id)).toEqual(input.filter((page) => page.keep).map((page) => page.id));
    expect(distillInput.sessionDiff.length).toBeGreaterThan(0);
    expect(pack.markdown).not.toContain(DEMO_AWS_KEY);
    expect(pack.markdown).toContain("[REDACTED_AWS_KEY]");
    expect(pack.scrub).toContainEqual({ kind: "AWS_KEY", count: 2 });
    expect(pack.nodes).toEqual(["stripe-idempotency", "webhook-dedupe", "payment-retries"]);
    expect(pack.eval).toMatchObject({ passedWithout: 0, passedWith: 3, lift: 1 });
    expect(sources).toEqual(["live", "live", "live", "mock"]);
  });

  it.each(["personal", "pii"] as const)("rejects a kept %s page", async (cls) => {
    const input = pages();
    input.find((page) => page.class === cls)!.keep = true;
    await expect(createGates({ llm: fakeLlm() }).run(input)).rejects.toThrow();
  });

  it("rejects when every page is pruned", async () => {
    await expect(createGates({ llm: fakeLlm() }).run(pages().map((page) => ({ ...page, keep: false })))).rejects.toThrow();
  });

  it("rejects a scrub result whose rescan still finds a secret", async () => {
    const scrub = vi.fn((text: string) => ({ text, report: [], rescan: 1 }));
    await expect(createGates({ llm: fakeLlm(), scrub }).run(pages())).rejects.toThrow();
    expect(scrub).toHaveBeenCalledOnce();
  });

  it.each(["invalid JSON", "rejected request"])("falls back only for distillation on %s", async (reason) => {
    const sources: string[] = [];
    const response = reason === "invalid JSON" ? "{" : new Error("unavailable");
    const pack = await createGates({ llm: fakeLlm(response) }).run(pages(), {}, (_gate, source) => sources.push(source));
    expect(sources).toEqual(["live", "mock", "live", "mock"]);
    expect(pack.markdown).not.toEqual(markdown("fails."));
  });

  it("falls back on classification failure and continues with live distillation", async () => {
    let calls = 0;
    const llm: LlmClient = { complete: async () => ++calls === 1 ? "{" : distilled() };
    const sources: string[] = [];
    const pack = await createGates({ llm }).run(pages(), {}, (_gate, source) => sources.push(source));
    expect(sources).toEqual(["mock", "live", "live", "mock"]);
    expect(pack.markdown).toEqual(markdown("fails."));
  });

  it("selects the Anthropic client only when a key is supplied and hides errors", async () => {
    const key = "fake" + "-api" + "-key";
    const fetch = vi.fn(async () => { throw new Error(key); });
    vi.stubGlobal("fetch", fetch);
    const sources: string[] = [];
    await createGates().run(pages(), {}, (_gate, source) => sources.push(source));
    expect(fetch).not.toHaveBeenCalled();
    expect(sources).toEqual(["mock", "mock", "live", "mock"]);
    sources.length = 0;
    const pack = await createGates().run(pages(), { ANTHROPIC_API_KEY: key }, (_gate, source) => sources.push(source));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sources).toEqual(["mock", "mock", "live", "mock"]);
    expect(JSON.stringify(pack)).not.toContain(key);
  });

  it("emits overdue phases as soon as a slow gate finishes", async () => {
    vi.useFakeTimers();
    const base = fakeLlm();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const llm: LlmClient = { complete: async (input) => {
      if (input.system.startsWith("Classify")) await pending;
      return base.complete(input);
    } };
    const api = createApi({ gates: createGates({ llm }) });
    const compile = await api(new Request("https://example.test/api/packs/compile", { method: "POST" }), {});
    const { jobId } = await compile.json() as { jobId: string };
    const stream = await api(new Request(`https://example.test/api/jobs/${jobId}/events`), {});
    const reader = stream.body!.getReader();
    const read = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value).trim().slice(5));
    expect(await read()).toMatchObject({ phase: 1 });
    const second = read();
    let settled = false;
    void second.then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(2500);
    expect(settled).toBe(false);
    release();
    expect(await second).toMatchObject({ phase: 2, atMs: 1000 });
    expect(await read()).toMatchObject({ phase: 3, atMs: 2000 });
    await reader.cancel();
  });

  it("reports a rejected gate through SSE after a keep toggle", async () => {
    vi.useFakeTimers();
    const api = createApi({ gates: createGates({ llm: fakeLlm() }) });
    const request = (path: string, method = "GET", body?: unknown) => api(new Request(`https://example.test/api${path}`, {
      method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    }), {});
    const patch = await request("/memory/standup-notes", "PATCH", { keep: true });
    expect(patch.status).toBe(200);
    const compile = await request("/packs/compile", "POST", {});
    const { jobId } = await compile.json() as { jobId: string };
    const stream = await request(`/jobs/${jobId}/events`);
    const result = stream.text();
    await vi.runAllTimersAsync();
    const events = (await result).trim().split("\n\n").map((event) => JSON.parse(event.slice(5)));
    expect(events).toEqual([{ phase: 1, atMs: 0 }, { error: "gate_failed", gate: "prune" }]);
  });

  it("streams on the timetable and publishes the scrubbed pack without exposing the key", async () => {
    vi.useFakeTimers();
    const apiKey = "fake" + "-api" + "-key";
    const api = createApi({ gates: createGates({ llm: fakeLlm(distilled(`contains ${DEMO_AWS_KEY}.`)) }) });
    const request = (path: string, method = "GET", body?: unknown) => api(new Request(`https://example.test/api${path}`, {
      method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    }), { ANTHROPIC_API_KEY: apiKey });
    const compile = await request("/packs/compile", "POST", {});
    const { jobId } = await compile.json() as { jobId: string };
    const stream = await request(`/jobs/${jobId}/events`);
    const reader = stream.body!.getReader();
    const read = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value).trim().slice(5));
    expect(await read()).toMatchObject({ phase: 1, atMs: 0 });
    for (let index = 1; index < FACTORY_TIMELINE_MS.length; index++) {
      const next = read();
      let settled = false;
      void next.then(() => { settled = true; });
      await vi.advanceTimersByTimeAsync(FACTORY_TIMELINE_MS[index] - FACTORY_TIMELINE_MS[index - 1] - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const event = await next;
      expect(event).toMatchObject({ phase: index + 1, atMs: FACTORY_TIMELINE_MS[index], source: ["live", "live", "live", "mock"][index - 1] });
      expect(JSON.stringify(event)).not.toContain(apiKey);
      expect(JSON.stringify(event)).not.toContain(DEMO_AWS_KEY);
      if (event.pack) {
        const published = await request(`/packs/${event.pack.id}/publish`, "POST", {});
        const body = await published.text();
        expect(published.status).toBe(200);
        expect(body).not.toContain(DEMO_AWS_KEY);
        expect(body).not.toContain(apiKey);
        expect(JSON.parse(body).pack).toMatchObject({ markdown: event.pack.markdown, nodes: ["stripe-idempotency", "webhook-dedupe", "payment-retries"], scrub: expect.arrayContaining([{ kind: "AWS_KEY", count: 2 }, { kind: "HOST", count: 1 }, { kind: "GH_TOKEN", count: 1 }]), eval: event.pack.eval });
      }
    }
  });
});
