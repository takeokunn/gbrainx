import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEMORY_PAGES } from "../model";
import { createLiveClient, type Source } from "./client";

function fixture() {
  const sources: (Source & { url: string })[] = [];
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ ok: true }));
  const client = createLiveClient({
    fetch: fetcher,
    eventSource: (url) => {
      const source: Source & { url: string } = { url, onopen: null, onmessage: null, onerror: null, close: vi.fn() };
      sources.push(source);
      return source;
    },
  });
  return { client, fetcher, sources };
}

function message(source: Source, data: unknown) {
  source.onmessage?.call(source as EventSource, { data: JSON.stringify(data) } as MessageEvent);
}

describe("live API client", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends demo pages and each factory operation to the API", async () => {
    const { client, fetcher } = fixture();
    await client.upload();
    await client.toggle("page/id", false);
    await client.compile();
    await client.publish("pack/id");
    await client.reset();
    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/memory", "POST"], ["/api/memory/page%2Fid", "PATCH"],
      ["/api/packs/compile", "POST"], ["/api/packs/pack%2Fid/publish", "POST"],
      ["/api/demo/reset", "POST"],
    ]);
    const upload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(upload.pages.map((page: { id: string; keep: boolean }) => [page.id, page.keep]))
      .toEqual(MEMORY_PAGES.map(({ id, expertise }) => [id, expertise]));
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({ keep: false });
    client.dispose();
  });

  it("rejects HTTP errors and aborts a request on timeout", async () => {
    const { client, fetcher } = fixture();
    fetcher.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(client.compile()).rejects.toThrow();
    fetcher.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const pending = client.upload();
    const assertion = expect(pending).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(10000);
    await assertion;
    client.dispose();
  });

  it("delivers job and session events and closes completed jobs", () => {
    const { client, sources } = fixture();
    const job = vi.fn((value: unknown) => (value as { phase: number }).phase === 5);
    const session = vi.fn();
    const failure = vi.fn();
    client.job("job/id", job, failure);
    client.session("session/id", session, failure);
    expect(sources.map(({ url }) => url)).toEqual(["/api/jobs/job%2Fid/events", "/api/sessions/session%2Fid/events"]);
    message(sources[0], { phase: 2 });
    message(sources[0], { phase: 5, pack: { id: "pack" } });
    message(sources[1], { type: "buy", packId: "pack", transactionId: "tx", balanceUsd: 9.5, at: "now" });
    expect(job).toHaveBeenCalledTimes(2);
    expect(session).toHaveBeenCalledWith(expect.objectContaining({ type: "buy", balanceUsd: 9.5 }));
    expect(sources[0].close).toHaveBeenCalledOnce();
    expect(failure).not.toHaveBeenCalled();
    client.dispose();
    expect(sources[1].close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports stream errors and timeouts, and disposal cancels pending work", async () => {
    const { client, sources, fetcher } = fixture();
    const failure = vi.fn();
    client.job("job", () => false, failure);
    sources[0].onerror?.call(sources[0] as EventSource, new Event("error"));
    expect(failure).toHaveBeenCalledOnce();
    expect(sources[0].close).toHaveBeenCalledOnce();
    client.session("demo", vi.fn(), failure);
    await vi.advanceTimersByTimeAsync(30000);
    expect(failure).toHaveBeenCalledTimes(2);
    fetcher.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const pending = client.compile();
    const assertion = expect(pending).rejects.toThrow("aborted");
    client.dispose();
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps an established session open and resets the job idle deadline", async () => {
    const { client, sources } = fixture();
    const failure = vi.fn();
    client.session("demo", vi.fn(), failure);
    message(sources[0], { type: "loop" });
    client.job("job", () => false, failure);
    await vi.advanceTimersByTimeAsync(45000);
    message(sources[1], { phase: 2 });
    await vi.advanceTimersByTimeAsync(45000);
    expect(failure).not.toHaveBeenCalled();
    expect(sources[0].close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(15000);
    expect(failure).toHaveBeenCalledOnce();
    client.dispose();
  });

  it("accepts an open event as session establishment", async () => {
    const { client, sources } = fixture();
    const failure = vi.fn();
    client.session("demo", vi.fn(), failure);
    sources[0].onopen?.call(sources[0] as EventSource, new Event("open"));
    await vi.advanceTimersByTimeAsync(60000);
    expect(failure).not.toHaveBeenCalled();
    client.dispose();
  });
});
