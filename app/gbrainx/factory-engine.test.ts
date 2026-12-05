import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEngine, toView, type FactoryEvent } from "./factory-engine";
import { initialFactoryState } from "./factory-state";

const alpha = "# Alpha\n\nA retry may cause a duplicate charge. Use an idempotency key for the retry. See [[beta]].\n";
const beta = "# Beta\n\nUse an idempotency key for the retry. A duplicate charge follows without one. See [[alpha]].\n";
const source = [{ name: "alpha.md", markdown: alpha }, { name: "beta.md", markdown: beta }];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function start() {
  const events: FactoryEvent[] = [];
  const engine = createEngine((event) => events.push(event));
  return { events, engine, gates: () => events.filter((event) => event.type === "gate").map((event) => event.gate) };
}

describe("engine", () => {
  it("reports each gate in order and ends at gate 5 with a view that holds no page text", async () => {
    const { events, engine, gates } = start();
    engine.handle({ type: "load", id: 1, source });
    await vi.advanceTimersByTimeAsync(6000);
    expect(events[0]).toMatchObject({ type: "loaded", id: 1, pages: 2 });
    expect(gates()).toEqual([1, 2, 3, 4, 5]);
    const views = events.filter((event) => event.type === "view");
    expect(views.length).toBe(4);
    const last = views.at(-1)!.view;
    expect(last.pages.map((page) => page.markdown)).toEqual(["", ""]);
    expect(last.scrub?.result.markdown).toBe("");
    expect(last.scrub?.before).toBe("");
    expect(last.paragraphs.length).toBeGreaterThan(0);
  });

  it("rejects a load without Markdown and keeps the previous state", async () => {
    const { events, engine } = start();
    engine.handle({ type: "load", id: 7, source: [{ name: "photo.png", markdown: "" }] });
    expect(events).toEqual([{ type: "rejected", id: 7 }]);
  });

  it("stops a run when it is reset and when a new load replaces it", async () => {
    const { events, engine, gates } = start();
    engine.handle({ type: "load", id: 1, source });
    await vi.advanceTimersByTimeAsync(1500);
    engine.reset();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(gates()).not.toContain(5);
    events.length = 0;
    engine.handle({ type: "load", id: 2, source });
    await vi.advanceTimersByTimeAsync(500);
    engine.handle({ type: "load", id: 3, source });
    await vi.advanceTimersByTimeAsync(6000);
    expect(gates().filter((gate) => gate === 5)).toHaveLength(1);
  });

  it("re-runs gates 2 to 4 after a choice and builds the pack from the state it holds", async () => {
    const { events, engine, gates } = start();
    engine.handle({ type: "load", id: 1, source });
    await vi.advanceTimersByTimeAsync(6000);
    events.length = 0;
    engine.handle({ type: "choose", ids: [], keep: true });
    await vi.advanceTimersByTimeAsync(2000);
    expect(gates()).toEqual([2, 3, 4, 5]);
    events.length = 0;
    engine.handle({ type: "confirm", id: 9, existingIds: [], now: "2026-01-01T00:00:00.000Z" });
    const confirmed = events.find((event) => event.type === "confirmed")!;
    expect(confirmed).toMatchObject({ type: "confirmed", id: 9, outcome: { ok: true } });
    if (confirmed.type !== "confirmed" || !confirmed.outcome.ok) throw new Error("not confirmed");
    expect(confirmed.outcome.draft.markdown).toContain("idempotency");
    expect(confirmed.outcome.pages.some((page) => page.markdown.includes("duplicate charge"))).toBe(true);
    expect(confirmed.view.draft).toBeNull();
  });

  it("refuses to confirm before anything is loaded", () => {
    const { events, engine } = start();
    engine.handle({ type: "confirm", id: 1, existingIds: [], now: "2026-01-01T00:00:00.000Z" });
    expect(events[0]).toMatchObject({ type: "confirmed", outcome: { ok: false, reason: "scrub" } });
  });
});

describe("toView", () => {
  it("keeps an excerpt of a paragraph and nothing of the pages", () => {
    const view = toView({ ...initialFactoryState, pages: [{ id: "a", title: "A", markdown: "x".repeat(1000), links: [], class: "expertise", keep: true }], paragraphs: [{ id: "a#1", pageId: "a", markdown: "y".repeat(1000), class: "expertise", confidence: 1, keep: true, confirmed: true } as never] });
    expect(view.pages[0].markdown).toBe("");
    expect(view.paragraphs[0].markdown).toHaveLength(400);
  });
});
