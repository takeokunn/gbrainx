// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { StaticEvaluationError } from "../../packages/core/src/index";
import { createFactoryPack, initialFactoryState, type FactoryState } from "./factory-state";
import { EvaluationFeedback } from "./evaluation-feedback";

vi.mock("./factory-state", async (importOriginal) => ({
  ...await importOriginal<typeof import("./factory-state")>(),
  createFactoryPack: vi.fn(),
}));

afterEach(() => { document.body.innerHTML = ""; vi.resetAllMocks(); });

for (const [lang, expected] of [["ja", "孤立したページ: 1 件"], ["en", "Isolated pages: 1"]] as const) {
  it(`shows isolated pages and static evaluation issues in ${lang}`, async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.mocked(createFactoryPack).mockImplementation(() => { throw new StaticEvaluationError([{ code: "page_copying", location: { pageId: "a" } }]); });
    const dispatch = vi.fn();
    const state = { ...initialFactoryState, distilled: {}, scrub: {}, distillationCheck: { isolatedPageIds: ["orphan"] }, evaluation: { ...initialFactoryState.evaluation, static: { orphanCount: 1 } } } as FactoryState;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<EvaluationFeedback state={state} lang={lang} dispatch={dispatch} />));
    expect(container.querySelector('[data-testid="orphan-count"]')?.textContent).toContain(expected);
    expect(container.querySelector('[data-testid="evaluation-issue-page_copying"]')?.textContent).toContain(lang === "ja" ? "ページにテスト名やコード" : "Remove copied test names or code from the page");
    expect(container.querySelector('[data-testid="evaluation-issue-page_copying"]')?.textContent).toContain("a");
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="select-connected-pages"]')!.click());
    expect(dispatch).toHaveBeenCalledWith({ type: "select-connected" });
    await act(async () => root.unmount());
  });
}
