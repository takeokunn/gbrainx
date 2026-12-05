import { afterEach, describe, expect, it, vi } from "vitest";
import { FACTORY_TIMELINE_MS } from "../../demo/model";
import type { GBrainPack } from "../types";
import { createApi, MemoryStore, type GateRunner } from "./handler";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const call = (api: ReturnType<typeof createApi>, path: string, method = "GET", body?: unknown, env: unknown = {}) =>
  api(new Request(`https://example.test/api${path}`, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }), env);
const pack = (store: MemoryStore, id: string): GBrainPack => ({ ...store.packs.get("nixos-native-clib-linking")!, id });

describe("compile wiring in the API", () => {
  it("passes the stored pages, the posted session diff and the environment to the gates", async () => {
    const store = new MemoryStore();
    const run = vi.fn<GateRunner["run"]>(async () => pack(store, "p"));
    const api = createApi({ store, gates: { run } });
    await call(api, "/memory", "POST", { sessionDiff: "posted diff" });
    const env = { marker: 1 };
    expect((await call(api, "/packs/compile", "POST", {}, env)).status).toBe(202);
    await vi.waitFor(() => expect(run).toHaveBeenCalledOnce());
    const [pages, passedEnv, , diff] = run.mock.calls[0];
    expect(pages.map((page) => page.id)).toEqual([...store.pages.keys()]);
    expect(passedEnv).toBe(env);
    expect(diff).toBe("posted diff");
  });

  it("includes the pack only in the last phase event", async () => {
    vi.useFakeTimers();
    const store = new MemoryStore();
    const api = createApi({ store, gates: { run: async () => pack(store, "p") } });
    const { jobId } = await (await call(api, "/packs/compile", "POST", {})).json() as { jobId: string };
    const text = call(api, `/jobs/${jobId}/events`).then((response) => response.text());
    await vi.runAllTimersAsync();
    const events = (await text).trim().split("\n\n").map((event) => JSON.parse(event.slice(5)) as { phase: number; pack?: GBrainPack });
    expect(events.map((event) => event.pack?.id)).toEqual(FACTORY_TIMELINE_MS.map((_, index) => index === FACTORY_TIMELINE_MS.length - 1 ? "p" : undefined));
  });

  it("does not store a pack for a job that a reset removed", async () => {
    const store = new MemoryStore();
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => { finish = resolve; });
    const api = createApi({ store, gates: { run: async () => { await gate; return pack(store, "late-pack"); } } });
    await call(api, "/packs/compile", "POST", {});
    await call(api, "/demo/reset", "POST", {});
    finish();
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
    expect(store.packs.has("late-pack")).toBe(false);
  });

  it("stops encoding events after the client cancels the stream", async () => {
    vi.useFakeTimers();
    const store = new MemoryStore();
    const api = createApi({ store, gates: { run: async () => pack(store, "p") } });
    const { jobId } = await (await call(api, "/packs/compile", "POST", {})).json() as { jobId: string };
    const reader = (await call(api, `/jobs/${jobId}/events`)).body!.getReader();
    await reader.read();
    const encode = vi.spyOn(TextEncoder.prototype, "encode");
    await reader.cancel();
    await vi.runAllTimersAsync();
    expect(encode).not.toHaveBeenCalled();
  });
});
