import { afterEach, describe, expect, it, vi } from "vitest";
import { createFactoryClient } from "./factory-client";
import type { FactoryEvent } from "./factory-engine";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const source = [{ name: "alpha.md", markdown: "# Alpha\n\nA retry may cause a duplicate charge.\n" }];

class FakeWorker {
  static all: FakeWorker[] = [];
  sent: unknown[] = [];
  terminated = false;
  onmessage: ((message: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: URL, public options: WorkerOptions) { FakeWorker.all.push(this); }
  postMessage(message: unknown) { this.sent.push(message); }
  terminate() { this.terminated = true; }
}

describe("createFactoryClient", () => {
  it("runs the pipeline in the page when there is no Worker", async () => {
    vi.useFakeTimers();
    const events: FactoryEvent[] = [];
    const client = createFactoryClient((event) => events.push(event));
    client.send({ type: "load", id: 1, source });
    expect(events[0]).toMatchObject({ type: "loaded", id: 1, pages: 1 });
    client.dispose();
  });

  it("falls back to the page when the Worker cannot be made", () => {
    vi.stubGlobal("Worker", class { constructor() { throw new Error("no worker"); } });
    const events: FactoryEvent[] = [];
    const client = createFactoryClient((event) => events.push(event));
    client.send({ type: "load", id: 2, source: [] });
    expect(events).toEqual([{ type: "rejected", id: 2 }]);
  });

  it("talks to a module worker, forwards its events, and replaces the thread to cancel", () => {
    FakeWorker.all = [];
    vi.stubGlobal("Worker", FakeWorker);
    const events: FactoryEvent[] = [];
    const client = createFactoryClient((event) => events.push(event));
    const [first] = FakeWorker.all;
    expect(first.options).toEqual({ type: "module" });
    client.send({ type: "flush" });
    expect(first.sent).toEqual([{ type: "flush" }]);
    first.onmessage?.({ data: { type: "gate", gate: 3 } } as MessageEvent);
    expect(events).toEqual([{ type: "gate", gate: 3 }]);
    client.cancel();
    expect(first.terminated).toBe(true);
    expect(FakeWorker.all).toHaveLength(2);
    client.send({ type: "flush" });
    expect(FakeWorker.all[1].sent).toEqual([{ type: "flush" }]);
    client.dispose();
    expect(FakeWorker.all[1].terminated).toBe(true);
  });
});
