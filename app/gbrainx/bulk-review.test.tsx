// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, type Paragraph } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState, isPending, reviewCounts, type FactoryState } from "./factory-state";
import { FactoryScreen, useFactory } from "./factory";

afterEach(() => { document.body.innerHTML = ""; });

// Pages ctx-N are linked only from personal pages, so their paragraphs are yellow (confidence 0.6).
function classified(contexts: number): FactoryState {
  const files = [
    { name: "guide.md", markdown: "Use an idempotency key for retries." },
    ...Array.from({ length: contexts }, (_, i) => ({ name: `standup-${i}.md`, markdown: `Standup ${i}. See [[ctx-${i}]].` })),
    ...Array.from({ length: contexts }, (_, i) => ({ name: `ctx-${i}.md`, markdown: `Retry note ${i}.` })),
  ];
  return factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: parse(files) }), { type: "classify" });
}

describe("bulk review reducer", () => {
  it("counts confident paragraphs as decided and only yellow ones as undecided", () => {
    const state = classified(3);
    expect(state.paragraphs.filter(isPending)).toHaveLength(3);
    const counts = reviewCounts(state.paragraphs);
    expect(counts.pending).toBe(3);
    expect(counts.pending + counts.kept + counts.dropped).toBe(state.paragraphs.length);
    expect(state.paragraphs.find((p) => p.id === "guide#1")).toMatchObject({ keep: true });
    expect(state.pruningPassed).toBe(false);
  });

  it("keeps all remaining, then lets pruning pass, and undoes exactly once", () => {
    const state = classified(3);
    const kept = factoryReducer(state, { type: "bulk-review", scope: { by: "all" }, keep: true });
    expect(reviewCounts(kept.paragraphs).pending).toBe(0);
    expect(kept.paragraphs.filter((p) => p.id.startsWith("ctx-")).every((p) => p.keep)).toBe(true);
    expect(kept.pruningPassed).toBe(true);
    const undone = factoryReducer(kept, { type: "undo-bulk" });
    expect(undone.paragraphs).toEqual(state.paragraphs);
    expect(undone.pruningPassed).toBe(false);
    expect(factoryReducer(undone, { type: "undo-bulk" })).toBe(undone);
  });

  it("drops all remaining without touching decided paragraphs", () => {
    const dropped = factoryReducer(classified(2), { type: "bulk-review", scope: { by: "all" }, keep: false });
    expect(dropped.paragraphs.filter((p) => p.id.startsWith("ctx-")).every((p) => !p.keep && p.confirmed)).toBe(true);
    expect(dropped.paragraphs.find((p) => p.id === "guide#1")).toMatchObject({ keep: true });
  });

  it("limits a bulk action to one page or one reason", () => {
    const state = classified(3);
    const page = factoryReducer(state, { type: "bulk-review", scope: { by: "page", pageId: "ctx-1" }, keep: true });
    expect(reviewCounts(page.paragraphs).pending).toBe(2);
    const reason = factoryReducer(state, { type: "bulk-review", scope: { by: "reason", reason: "Only personal or customer pages link to this page." }, keep: false });
    expect(reviewCounts(reason.paragraphs).pending).toBe(0);
    const none = factoryReducer(state, { type: "bulk-review", scope: { by: "reason", reason: "no such reason" }, keep: true });
    expect(none).toBe(state);
  });

  it("never keeps a sensitive paragraph, even when keeping everything", () => {
    const state = classified(1);
    const secret: Paragraph = { ...state.paragraphs.find((p) => p.id === "ctx-0#1")!, class: "secret" };
    const seeded = { ...state, paragraphs: state.paragraphs.map((p) => p.id === secret.id ? secret : p) };
    const kept = factoryReducer(seeded, { type: "bulk-review", scope: { by: "all" }, keep: true });
    expect(kept.paragraphs.find((p) => p.id === secret.id)).toMatchObject({ keep: false, confirmed: true });
  });

  it("drops the undo snapshot on any other action", () => {
    const kept = factoryReducer(classified(2), { type: "bulk-review", scope: { by: "all" }, keep: true });
    expect(kept.undoParagraphs).not.toBeNull();
    expect(factoryReducer(kept, { type: "review", id: "ctx-0#1", keep: false }).undoParagraphs).toBeNull();
  });
});

describe("review panel", () => {
  async function mount(contexts: number, lang: "en" | "ja" = "en") {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const files = [...Array.from({ length: contexts }, (_, i) => ({ name: `standup-${i}.md`, markdown: `Standup ${i}. See [[ctx-${i}]].` })),
      ...Array.from({ length: contexts }, (_, i) => ({ name: `ctx-${i}.md`, markdown: `Retry note ${i}.` }))];
    function Harness() {
      const factory = useFactory(vi.fn(), lang);
      return <>
        <button data-testid="go" onClick={() => { factory.load(files); }} />
        <button data-testid="classify" onClick={factory.runClassify} />
        <FactoryScreen factory={factory} ready={false} publish={() => {}} />
      </>;
    }
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<Harness />));
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="go"]')!.click());
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="classify"]')!.click());
    return { container, root };
  }
  const q = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);

  it("shows counts, bulk keep and undo", async () => {
    const { container, root } = await mount(3);
    expect(q(container, "review-counts")!.textContent).toBe("Undecided 3 · Keep 0 · Drop 3");
    expect(container.textContent).toContain("all 4 gates still run");
    await act(async () => q(container, "keep-all")!.click());
    expect(q(container, "review-counts")!.textContent).toBe("Undecided 0 · Keep 3 · Drop 3");
    expect(q(container, "keep-all")!.hasAttribute("disabled")).toBe(true);
    await act(async () => q(container, "undo-bulk")!.click());
    expect(q(container, "review-counts")!.textContent).toBe("Undecided 3 · Keep 0 · Drop 3");
    expect(q(container, "undo-bulk")).toBeNull();
    await act(async () => root.unmount());
  });

  it("decides one paragraph per key press and moves to the next undecided", async () => {
    const { container, root } = await mount(3);
    const press = async (key: string) => act(async () => { q(container, "review-panel")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    expect(q(container, "paragraph-ctx-0#1")!.dataset.current).toBe("true");
    await press("k");
    expect(q(container, "review-counts")!.textContent).toBe("Undecided 2 · Keep 1 · Drop 3");
    expect(q(container, "paragraph-ctx-1#1")!.dataset.current).toBe("true");
    await press("D");
    expect(q(container, "review-counts")!.textContent).toBe("Undecided 1 · Keep 1 · Drop 4");
    await act(async () => root.unmount());
  });

  it("folds the one-by-one list above 20 undecided paragraphs and shows Japanese text", async () => {
    const few = await mount(5, "ja");
    expect(q(few.container, "review-each")!.hasAttribute("open")).toBe(true);
    expect(q(few.container, "review-counts")!.textContent).toBe("未判断 5・残す 0・外す 5");
    await act(async () => few.root.unmount());
    document.body.innerHTML = "";
    const many = await mount(21);
    expect(q(many.container, "review-each")!.hasAttribute("open")).toBe(false);
    await act(async () => many.root.unmount());
  });
});
