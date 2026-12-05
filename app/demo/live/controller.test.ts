import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoController } from "../controller";
import { MEMORY_PAGES } from "../model";
import { createLiveClient, type Source } from "./client";

function setup(mode: "live" | "mock" = "live") {
  const sources: (Source & { url: string })[] = [];
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (url) => {
    if (url === "/api/memory") return Response.json({ pages: MEMORY_PAGES.map(({ id }) => ({ id, keep: false })) });
    if (url === "/api/packs/compile") return Response.json({ jobId: "job" });
    return Response.json({ ok: true });
  });
  const createClient = vi.fn(() => createLiveClient({ fetch: fetcher, eventSource: (url) => {
    const source: Source & { url: string } = { url, onopen: null, onmessage: null, onerror: null, close: vi.fn() };
    sources.push(source);
    return source;
  } }));
  const controller = createDemoController("ja", { mode, session: "test-session", createClient });
  return { controller, fetcher, sources, createClient };
}

function send(source: Source, data: unknown) {
  source.onmessage?.call(source as EventSource, { data: JSON.stringify(data) } as MessageEvent);
}
async function settle() { for (let i = 0; i < 50; i++) await Promise.resolve(); }

describe("demo live connection", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("does not create a client or request in mock mode", () => {
    const { controller, createClient, fetcher } = setup("mock");
    controller.start();
    controller.actions.upload();
    controller.actions.toggleKeep(MEMORY_PAGES[0].id);
    controller.actions.compile();
    controller.actions.publish();
    controller.actions.play();
    controller.actions.restart();
    expect(createClient).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("applies classification, job progress, pack ID, and session events", async () => {
    const { controller, fetcher, sources } = setup();
    controller.start();
    expect(sources[0].url).toBe("/api/sessions/test-session/events");
    controller.actions.play();
    expect(controller.getSnapshot().tPhase).toBe(0);
    controller.actions.upload();
    await settle();
    expect(controller.getSnapshot().keep[MEMORY_PAGES[0].id]).toBe(false);
    controller.actions.toggleKeep(MEMORY_PAGES[0].id);
    await settle();
    expect(fetcher).toHaveBeenCalledWith(`/api/memory/${MEMORY_PAGES[0].id}`, expect.objectContaining({ method: "PATCH", body: JSON.stringify({ keep: true }) }));
    controller.actions.reviewParagraph("keep");
    controller.actions.compile();
    await settle();
    expect(sources[1].url).toBe("/api/jobs/job/events");
    send(sources[1], { phase: 3, atMs: 2000 });
    expect(controller.getSnapshot().fPhase).toBe(3);
    send(sources[1], { phase: 5, pack: { id: "real-pack" } });
    expect(controller.getSnapshot().fPhase).toBe(5);
    controller.actions.publish();
    expect(fetcher).toHaveBeenCalledWith("/api/packs/real-pack/publish", expect.objectContaining({ method: "POST" }));
    send(sources[0], { type: "buy", packId: "real-pack", transactionId: "tx", balanceUsd: 9.5, at: "now" });
    expect(controller.getSnapshot().tPhase).toBe(3);
    send(sources[0], { type: "mount", packId: "real-pack", tokens: 42, at: "now" });
    expect(controller.getSnapshot().tPhase).toBe(4);
    send(sources[0], { type: "attempt", n: 3, ok: false, at: "now" });
    expect(controller.getSnapshot().tPhase).toBe(5);
    send(sources[0], { type: "solved", at: "now" });
    expect(controller.getSnapshot().tPhase).toBe(6);
    controller.actions.restart();
    expect(fetcher).toHaveBeenCalledWith("/api/demo/reset", expect.objectContaining({ method: "POST" }));
    controller.dispose();
  });

  it("falls back to mock timelines after job and session stream failure", async () => {
    const { controller, sources } = setup();
    controller.start();
    controller.actions.upload();
    controller.actions.reviewParagraph("keep");
    controller.actions.compile();
    await settle();
    sources[1].onerror?.call(sources[1] as EventSource, new Event("error"));
    sources[0].onerror?.call(sources[0] as EventSource, new Event("error"));
    controller.actions.play();
    expect(controller.getSnapshot()).toMatchObject({ fPhase: 1, tPhase: 1 });
    expect(controller.getSnapshot()).toMatchObject({ source: "mock", fallback: ["job", "session"] });
    await vi.advanceTimersByTimeAsync(4300);
    expect(controller.getSnapshot()).toMatchObject({ fPhase: 5, tPhase: 6 });
    controller.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("closes the old subscription when restarted and disposed", () => {
    const { controller, sources } = setup();
    controller.start();
    controller.start();
    expect(sources).toHaveLength(1);
    controller.dispose();
    expect(sources[0].close).toHaveBeenCalledOnce();
    controller.start();
    expect(sources).toHaveLength(2);
    controller.dispose();
    expect(sources[1].close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("restarts both streams and ignores stale events and delayed responses", async () => {
    const { controller, sources, fetcher, createClient } = setup();
    let resolveUpload!: (response: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise((resolve) => { resolveUpload = resolve; }));
    controller.start();
    controller.actions.upload();
    controller.actions.reviewParagraph("keep");
    controller.actions.compile();
    resolveUpload(Response.json({ pages: MEMORY_PAGES.map(({ id }) => ({ id, keep: false })) }));
    await settle();
    expect(sources).toHaveLength(2);
    let resolveLate!: (response: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise((resolve) => { resolveLate = resolve; }));
    controller.actions.upload();
    controller.actions.restart();
    expect(sources[0].close).toHaveBeenCalledOnce();
    expect(sources[1].close).toHaveBeenCalledOnce();
    await settle();
    expect(createClient).toHaveBeenCalledTimes(2);
    expect(sources).toHaveLength(3);
    resolveLate(Response.json({ pages: MEMORY_PAGES.map(({ id }) => ({ id, keep: false })) }));
    send(sources[0], { type: "solved" });
    await settle();
    expect(controller.getSnapshot().tPhase).toBe(0);
    expect(controller.getSnapshot().keep[MEMORY_PAGES[0].id]).toBe(MEMORY_PAGES[0].expertise);
    controller.dispose();
  });

  it("records memory and publish failures as component fallbacks", async () => {
    const { controller, fetcher } = setup();
    controller.start();
    fetcher.mockResolvedValueOnce(new Response(null, { status: 500 }));
    controller.actions.upload();
    await settle();
    expect(controller.getSnapshot().fallback).toEqual(["memory"]);
    fetcher.mockResolvedValueOnce(new Response(null, { status: 500 }));
    controller.actions.publish();
    await settle();
    expect(controller.getSnapshot().fallback).toEqual(["memory", "publish"]);
    controller.dispose();
  });

  it("does not update state when a response arrives after disposal", async () => {
    const { controller, fetcher } = setup();
    let resolve!: (response: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    controller.start();
    controller.actions.upload();
    const before = controller.getSnapshot();
    controller.dispose();
    resolve(Response.json({ pages: MEMORY_PAGES.map(({ id }) => ({ id, keep: false })) }));
    await settle();
    expect(controller.getSnapshot()).toBe(before);
  });
});
