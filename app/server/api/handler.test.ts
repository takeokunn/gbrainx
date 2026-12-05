import { describe, expect, it } from "vitest";
import { FACTORY_TIMELINE_MS, MEMORY_PAGES, SESSION } from "../../demo/model";
import { createApi, MemoryStore } from "./handler";
import type { MemoryPage } from "../types";

const packId = "nixos-native-clib-linking";

function client() {
  const api = createApi();
  return (path: string, method = "GET", body?: unknown) => api(new Request(`https://example.test/api${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  }), {});
}

describe("Exchange API", () => {
  it("returns demo pages and persists a keep toggle", async () => {
    const request = client();
    const response = await request("/memory", "POST", {});
    expect(response.status).toBe(200);
    const { pages } = await response.json() as { pages: MemoryPage[] };
    expect(pages).toHaveLength(MEMORY_PAGES.length);
    expect(pages[0]).toMatchObject({ id: MEMORY_PAGES[0].id, keep: true });
    const changed = await request(`/memory/${MEMORY_PAGES[0].id}`, "PATCH", { keep: false });
    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({ page: { id: MEMORY_PAGES[0].id, keep: false } });
    const refreshed = await (await request("/memory", "POST", {})).json() as { pages: MemoryPage[] };
    expect(refreshed.pages[0].keep).toBe(false);
  });

  it("publishes, searches and predicts without buying a weak match", async () => {
    const request = client();
    expect((await request(`/packs/${packId}/publish`, "POST", {})).status).toBe(200);
    const search = await request(`/packs/search?errorSignature=${encodeURIComponent(SESSION.searchQuery)}`);
    expect(search.status).toBe(200);
    const results = await search.json() as { candidates: unknown[] };
    expect(results.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: packId, price: 0.5 }),
    ]));
    const match = await (await request(`/packs/${packId}/simulate`, "POST", { errorSignature: SESSION.searchQuery })).json() as { prediction: number; reason: string; shouldBuy: boolean };
    expect(match).toMatchObject({ prediction: 1, shouldBuy: true });
    expect(typeof match.reason).toBe("string");
    const weak = await (await request(`/packs/${packId}/simulate`, "POST", { errorSignature: "unrelated failure" })).json() as { prediction: number; shouldBuy: boolean };
    expect(weak.prediction).toBeLessThan(0.8);
    expect(weak.shouldBuy).toBe(false);
    expect((await request(`/packs/${packId}/mount?sessionId=one`)).status).toBe(402);
  });

  it("requires purchase for mount, charges once, and resets purchases", async () => {
    const request = client();
    await request(`/packs/${packId}/publish`, "POST", {});
    expect((await request(`/packs/${packId}/mount?sessionId=one`)).status).toBe(402);
    const first = await (await request(`/packs/${packId}/buy`, "POST", { sessionId: "one" })).json() as { transactionId: string; balanceUsd: number };
    const again = await (await request(`/packs/${packId}/buy`, "POST", { sessionId: "one" })).json() as { transactionId: string; balanceUsd: number };
    expect(first).toMatchObject({ balanceUsd: 9.5 });
    expect(typeof first.transactionId).toBe("string");
    expect(again).toMatchObject({ transactionId: first.transactionId, balanceUsd: 9.5 });
    expect((await request(`/packs/${packId}/mount?sessionId=other`)).status).toBe(402);
    const events = (await request("/sessions/one/events")).body!.getReader();
    const firstEvent = new TextDecoder().decode((await events.read()).value);
    expect(firstEvent.endsWith("\n\n")).toBe(true);
    expect(JSON.parse(firstEvent.slice(5))).toMatchObject({ type: "buy" });
    await events.cancel();
    const mounted = await request(`/packs/${packId}/mount?sessionId=one`);
    expect(mounted.status).toBe(200);
    const body = await mounted.json() as { markdown: string; tokens: number };
    expect(body.markdown).toContain("<gbrain-reference>");
    expect(body.tokens).toBeGreaterThan(0);
    expect((await request("/demo/reset", "POST", {})).status).toBe(200);
    expect((await request(`/packs/${packId}/mount?sessionId=one`)).status).toBe(402);
  });

  it("does not record repeat purchases and returns payment failures", async () => {
    const store = new MemoryStore();
    const api = createApi({ store });
    const buy = (sessionId: string) => api(new Request(`https://example.test/api/packs/${packId}/buy`, { method: "POST", body: JSON.stringify({ sessionId }) }));
    expect((await buy("one")).status).toBe(200);
    expect((await buy("one")).status).toBe(200);
    expect(store.sessions.get("one")?.filter((event) => event.type === "buy")).toHaveLength(1);
    const pack = store.packs.get(packId)!;
    store.packs.set("expensive", { ...pack, id: "expensive", priceUsd: 1.01 });
    const failed = await api(new Request("https://example.test/api/packs/expensive/buy", { method: "POST", body: JSON.stringify({ sessionId: "one" }) }));
    expect(failed.status).toBe(402);
    expect(await failed.json()).toHaveProperty("error");
    expect(store.sessions.get("one")?.filter((event) => event.type === "buy")).toHaveLength(1);
  });

  it("limits request bytes and validates page class types", async () => {
    const request = client();
    const response = await request("/memory", "POST", { sessionDiff: "x".repeat(1024 * 1024) });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "payload_too_large" });
    const valid = { id: "page", title: "title", markdown: "text", keep: true };
    expect((await request("/memory", "POST", { pages: [{ ...valid, class: ["expertise"] }] })).status).toBe(400);
    expect((await request("/memory", "POST", { pages: [{ ...valid, class: "expertise" }] })).status).toBe(200);
  });

  it("accepts exactly 1 MiB and rejects a longer body without Content-Length", async () => {
    const api = createApi();
    const send = (body: string) => api(new Request("https://example.test/api/memory", { method: "POST", body }));
    const boundary = "{}" + " ".repeat(1024 * 1024 - 2);
    expect((await send(boundary)).status).toBe(200);
    const oversized = await send(boundary + " ");
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toEqual({ error: "payload_too_large" });
  });

  it("evicts the oldest sessions and jobs", async () => {
    const store = new MemoryStore();
    const api = createApi({ store, gates: { run: async () => store.packs.get(packId)! } });
    for (let n = 0; n <= 200; n++) {
      const response = await api(new Request(`https://example.test/api/sessions/s${n}/events`, { method: "POST", body: JSON.stringify({ type: "loop", at: "now" }) }));
      expect(response.status).toBe(200);
    }
    expect(store.sessions.size).toBe(200);
    expect(store.sessions.has("s0")).toBe(false);
    expect(store.sessions.has("s1")).toBe(true);
    expect(store.sessions.has("s200")).toBe(true);
    let first = "";
    for (let n = 0; n <= 100; n++) {
      const response = await api(new Request("https://example.test/api/packs/compile", { method: "POST" }));
      const { jobId } = await response.json() as { jobId: string };
      if (n === 0) first = jobId;
    }
    expect(store.jobs.size).toBe(100);
    expect(store.jobs.has(first)).toBe(false);
    expect((await api(new Request(`https://example.test/api/jobs/${first}/events`))).status).toBe(404);
  });

  it("streams job progress and session events as SSE", async () => {
    const request = client();
    const compile = await request("/packs/compile", "POST", {});
    expect(compile.status).toBe(202);
    const { jobId } = await compile.json() as { jobId: string };
    expect(typeof jobId).toBe("string");
    const job = await request(`/jobs/${jobId}/events`);
    expect(job.headers.get("content-type")).toContain("text/event-stream");
    const progress = (await job.text()).trim().split("\n\n").map((event) => JSON.parse(event.slice(5)) as { phase: number; atMs: number });
    expect(progress.map(({ phase, atMs }) => ({ phase, atMs }))).toEqual(FACTORY_TIMELINE_MS.map((atMs, index) => ({ phase: index + 1, atMs })));
    await request(`/packs/${packId}/publish`, "POST", {});
    await request(`/packs/${packId}/buy`, "POST", { sessionId: "one" });
    const session = await request("/sessions/one/events");
    expect(session.headers.get("content-type")).toContain("text/event-stream");
    const reader = session.body!.getReader();
    const readEvent = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value).trim().slice(5));
    expect(await readEvent()).toMatchObject({ type: "buy", packId });
    await request(`/packs/${packId}/mount?sessionId=one`);
    expect(await readEvent()).toMatchObject({ type: "mount", packId });
    await reader.cancel();
  });
});
