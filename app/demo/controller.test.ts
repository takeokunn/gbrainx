import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoController } from "./controller";
import { initialState, MEMORY_PAGES } from "./model";

describe("demo controller", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("plays both timelines at their specified boundaries", () => {
    const controller = createDemoController("ja");
    const { actions, getSnapshot } = controller;
    actions.compile();
    expect(getSnapshot()).toMatchObject({ loaded: true, review: null, fPhase: 0 });
    actions.compile();
    expect(getSnapshot().fPhase).toBe(0);
    actions.reviewParagraph("keep");
    actions.compile();
    actions.play();
    expect(getSnapshot()).toMatchObject({ loaded: true, fPhase: 1, tPhase: 1 });
    let elapsed = 0;
    for (const [at, field, previous, next] of [
      [800, "tPhase", 1, 2], [1000, "fPhase", 1, 2],
      [1600, "tPhase", 2, 3], [2000, "fPhase", 2, 3],
      [2400, "tPhase", 3, 4], [3100, "fPhase", 3, 4],
      [3300, "tPhase", 4, 5], [4200, "fPhase", 4, 5],
      [4300, "tPhase", 5, 6],
    ] as const) {
      vi.advanceTimersByTime(at - elapsed - 1);
      expect(getSnapshot()[field]).toBe(previous);
      vi.advanceTimersByTime(1);
      expect(getSnapshot()[field]).toBe(next);
      elapsed = at;
    }
  });

  it("ignores compile and toggles while running, then replays from the start", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    const id = MEMORY_PAGES[0].id;
    actions.toggleKeep(id);
    expect(getSnapshot().keep[id]).toBe(false);
    actions.upload();
    actions.reviewParagraph("drop");
    actions.compile();
    for (const delay of [0, 1000, 1000, 1100]) {
      vi.advanceTimersByTime(delay);
      const before = getSnapshot();
      actions.toggleKeep(id);
      actions.compile();
      expect(getSnapshot()).toBe(before);
    }
    vi.advanceTimersByTime(1100);
    expect(getSnapshot().fPhase).toBe(5);
    actions.toggleKeep(id);
    expect(getSnapshot().keep[id]).toBe(true);
    actions.compile();
    expect(getSnapshot().fPhase).toBe(1);
    vi.advanceTimersByTime(4200);
    expect(getSnapshot().fPhase).toBe(5);
  });

  it("restarts everything except language and cancels both timelines", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.upload();
    actions.reviewParagraph("keep");
    actions.compile();
    actions.play();
    actions.publish();
    actions.setLang("en");
    actions.restart();
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
    vi.runAllTimers();
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
  });

  it("resets only the agent timeline and preserves factory and publication", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.upload();
    actions.reviewParagraph("keep");
    actions.compile();
    actions.publish();
    actions.play();
    vi.advanceTimersByTime(1000);
    const before = getSnapshot();
    actions.resetAgent();
    expect(getSnapshot()).toEqual({ ...before, tPhase: 0 });
    vi.advanceTimersByTime(3200);
    expect(getSnapshot()).toMatchObject({ fPhase: 5, published: true, tPhase: 0 });
  });

  it("ignores play while playing and allows replay after resolution", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.play();
    for (const delay of [0, 800, 1600]) {
      vi.advanceTimersByTime(delay);
      const before = getSnapshot();
      actions.play();
      expect(getSnapshot()).toBe(before);
    }
    vi.advanceTimersByTime(1900);
    expect(getSnapshot().tPhase).toBe(6);
    actions.play();
    expect(getSnapshot().tPhase).toBe(1);
  });

  it("clears an imported pack when replaying or resetting the agent", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.play();
    vi.advanceTimersByTime(4300);
    actions.importPack();
    expect(getSnapshot()).toMatchObject({ tPhase: 6, imported: true });
    actions.play();
    expect(getSnapshot()).toMatchObject({ tPhase: 1, imported: false });
    vi.advanceTimersByTime(4300);
    actions.importPack();
    expect(getSnapshot().imported).toBe(true);
    actions.resetAgent();
    expect(getSnapshot()).toMatchObject({ tPhase: 0, imported: false });
  });

  it("publishes to agent and changes language without disturbing state or timers", () => {
    const { actions, getSnapshot } = createDemoController("en");
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
    actions.upload();
    actions.reviewParagraph("keep");
    actions.setView("agent");
    actions.compile();
    actions.play();
    actions.publish();
    expect(getSnapshot()).toMatchObject({ published: true, view: "agent" });
    const before = getSnapshot();
    actions.setLang("ja");
    expect(getSnapshot()).toEqual({ ...before, lang: "ja" });
    vi.advanceTimersByTime(4300);
    expect(getSnapshot()).toMatchObject({ lang: "ja", fPhase: 5, tPhase: 6 });
  });

  it("marks earnings seen only after purchase and retains it across views", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.setView("earnings");
    expect(getSnapshot().earnSeen).toBe(false);
    actions.setView("agent");
    actions.play();
    vi.advanceTimersByTime(1600);
    expect(getSnapshot()).toMatchObject({ tPhase: 3, earnSeen: false });
    actions.setView("earnings");
    expect(getSnapshot().earnSeen).toBe(true);
    actions.setView("factory");
    expect(getSnapshot().earnSeen).toBe(true);
    actions.restart();
    expect(getSnapshot().earnSeen).toBe(false);
  });

  it("notifies subscribers and dispose cancels timers", () => {
    const controller = createDemoController("ja");
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    controller.actions.upload();
    controller.actions.reviewParagraph("keep");
    listener.mockClear();
    controller.actions.compile();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    controller.dispose();
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().fPhase).toBe(1);
  });
});
