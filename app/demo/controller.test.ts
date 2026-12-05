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
    actions.buy();
    expect(getSnapshot()).toMatchObject({ loaded: true, fPhase: 1, aPhase: "mounting" });
    vi.advanceTimersByTime(899);
    expect(getSnapshot()).toMatchObject({ fPhase: 1, aPhase: "mounting" });
    vi.advanceTimersByTime(1);
    expect(getSnapshot().aPhase).toBe("running");
    vi.advanceTimersByTime(99);
    expect(getSnapshot().fPhase).toBe(1);
    vi.advanceTimersByTime(1);
    expect(getSnapshot().fPhase).toBe(2);
    vi.advanceTimersByTime(999);
    expect(getSnapshot().fPhase).toBe(2);
    vi.advanceTimersByTime(1);
    expect(getSnapshot().fPhase).toBe(3);
    vi.advanceTimersByTime(99);
    expect(getSnapshot().aPhase).toBe("running");
    vi.advanceTimersByTime(1);
    expect(getSnapshot().aPhase).toBe("solved");
    vi.advanceTimersByTime(999);
    expect(getSnapshot().fPhase).toBe(3);
    vi.advanceTimersByTime(1);
    expect(getSnapshot().fPhase).toBe(4);
    vi.advanceTimersByTime(1099);
    expect(getSnapshot().fPhase).toBe(4);
    vi.advanceTimersByTime(1);
    expect(getSnapshot().fPhase).toBe(5);
  });

  it("ignores compile and toggles while running, then replays from the start", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    const id = MEMORY_PAGES[0].id;
    actions.toggleKeep(id);
    expect(getSnapshot().keep[id]).toBe(false);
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
    actions.compile();
    actions.buy();
    actions.publish();
    actions.setLang("en");
    actions.restart();
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
    vi.runAllTimers();
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
  });

  it("resets only the agent timeline and preserves factory and publication", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.compile();
    actions.publish();
    actions.buy();
    vi.advanceTimersByTime(1000);
    const before = getSnapshot();
    actions.resetAgent();
    expect(getSnapshot()).toEqual({ ...before, aPhase: "stuck" });
    vi.advanceTimersByTime(3200);
    expect(getSnapshot()).toMatchObject({ fPhase: 5, published: true, aPhase: "stuck" });
  });

  it("allows buying only while stuck", () => {
    const { actions, getSnapshot } = createDemoController("ja");
    actions.buy();
    for (const delay of [0, 900, 1200]) {
      vi.advanceTimersByTime(delay);
      const before = getSnapshot();
      actions.buy();
      expect(getSnapshot()).toBe(before);
    }
    actions.resetAgent();
    actions.buy();
    expect(getSnapshot().aPhase).toBe("mounting");
  });

  it("publishes to agent and changes language without disturbing state or timers", () => {
    const { actions, getSnapshot } = createDemoController("en");
    expect(getSnapshot()).toEqual({ ...initialState("en"), source: "mock", fallback: [] });
    actions.upload();
    actions.setView("agent");
    actions.compile();
    actions.buy();
    actions.publish();
    expect(getSnapshot()).toMatchObject({ published: true, view: "agent" });
    const before = getSnapshot();
    actions.setLang("ja");
    expect(getSnapshot()).toEqual({ ...before, lang: "ja" });
    vi.advanceTimersByTime(4200);
    expect(getSnapshot()).toMatchObject({ lang: "ja", fPhase: 5, aPhase: "solved" });
  });

  it("notifies subscribers and dispose cancels timers", () => {
    const controller = createDemoController("ja");
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    controller.actions.compile();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    controller.dispose();
    vi.runAllTimers();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().fPhase).toBe(1);
  });
});
