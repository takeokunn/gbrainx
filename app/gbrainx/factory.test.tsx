// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { previewPackRedactions } from "../../packages/core/src/index";
import { createFactoryPack } from "./factory-state";
import { FactoryScreen, useFactory } from "./factory";

vi.mock("./factory-state", async (importOriginal) => ({
  ...await importOriginal<typeof import("./factory-state")>(),
  createFactoryPack: vi.fn(),
}));
vi.mock("../../packages/core/src/index", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../packages/core/src/index")>(),
  previewPackRedactions: vi.fn(),
}));

afterEach(() => { document.body.innerHTML = ""; vi.resetAllMocks(); });

describe("pack creation errors", () => {
  for (const [lang, error, expected] of [
    ["ja", "Static evaluation failed", "静的検査に合格しませんでした。出典と評価入力を確認してください。"],
    ["en", "Static evaluation failed", "Static evaluation failed. Check the sources and evaluation inputs."],
    ["ja", "Static evaluation input is required", "静的検査の入力が必要です。テスト名またはテストコードを入力してください。"],
    ["en", "Static evaluation input is required", "Static evaluation inputs are required. Enter a test name or test code."],
  ] as const) {
    it(`shows ${error} in ${lang}`, async () => {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
      vi.mocked(createFactoryPack).mockImplementation(() => { throw new Error(error); });
      const setMessage = vi.fn();
      function Harness() {
        const factory = useFactory(setMessage, lang);
        return <><button onClick={factory.makePack}>Create</button><p role="alert">{factory.packError}</p></>;
      }
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      await act(async () => root.render(<Harness />));
      await act(async () => container.querySelector("button")!.click());
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(expected);
      expect(setMessage).toHaveBeenCalledWith("");
      await act(async () => root.unmount());
    });
  }

  it("preserves an unrelated error", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.mocked(createFactoryPack).mockImplementation(() => { throw new Error("unexpected failure"); });
    const setMessage = vi.fn();
    function Harness() { const factory = useFactory(setMessage); return <button onClick={factory.makePack}>Create</button>; }
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<Harness />));
    await act(async () => container.querySelector("button")!.click());
    expect(setMessage).toHaveBeenCalledWith("unexpected failure");
    await act(async () => root.unmount());
  });
});

it("shows low-confidence candidates with sources and lets the author select one", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const dispatch = vi.fn();
  function Harness() {
    const factory = useFactory(vi.fn());
    return <FactoryScreen factory={{ ...factory, dispatch, state: { ...factory.state, distilled: {
      fields: { symptom: [], cause: [], fix: [], avoid: [], verify: [] },
      errorSignatures: [], sourceIds: ["notes#1", "notes#2"], nodes: [],
      fallbackCandidates: [{ text: "A retry can charge twice", sourceId: "notes#2", confidence: 0.5 }],
    } } }} ready={false} publish={() => {}} />;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<Harness />));
  const candidates = container.querySelector('[data-testid="distill-fallback-candidates"]')!;
  expect(candidates.textContent).toContain("A retry can charge twice");
  expect(candidates.textContent).toContain("notes#2");
  expect(candidates.textContent).toContain("0.5");
  expect(container.querySelector<HTMLTextAreaElement>('[data-testid="distill-symptom"]')?.value).toBe("");
  await act(async () => candidates.querySelector("button")!.click());
  expect(dispatch).toHaveBeenCalledWith({ type: "distill-field", field: "symptom", entries: [{ text: "A retry can charge twice", sourceId: "notes#2" }] });
  await act(async () => root.unmount());
});

it.each([ ["ja", "要約", "ページ", "既存か生成か判別できません"], ["en", "Summary", "Page", "Cannot determine whether existing or generated"] ] as const)("shows pack redactions in %s", async (lang, summary, page, ambiguous) => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.mocked(previewPackRedactions).mockReturnValue([
    { location: "summary", symbol: "[REDACTED_EMAIL]", kind: "EMAIL", origin: "generated" },
    { location: { pageId: "notes" }, symbol: "[REDACTED_NAME_1]", kind: "NAME", origin: "ambiguous" },
  ]);
  function Harness() {
    const factory = useFactory(vi.fn(), lang);
    return <FactoryScreen factory={{ ...factory, state: { ...factory.state, stage: 3, distilled: {
      fields: { symptom: [], cause: [], fix: [], avoid: [], verify: [] }, errorSignatures: [], sourceIds: [], nodes: [],
    }, scrub: { dictionary: { terms: [], shared: [] }, result: { markdown: "", scrubbed: [], changes: [], remaining: 0 }, before: "", confirmed: false, adversarialReview: "not-applicable" } } }} ready={false} publish={() => {}} />;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<Harness />));
  const gate = container.querySelector('[data-testid="gate-scrub"]')!;
  expect(gate.textContent).toContain(summary);
  expect(gate.textContent).toContain(`${page} notes`);
  expect(gate.textContent).toContain("[REDACTED_EMAIL]");
  expect(gate.textContent).toContain("EMAIL");
  expect(gate.textContent).toContain("[REDACTED_NAME_1]");
  expect(gate.textContent).toContain(ambiguous);
  await act(async () => root.unmount());
});

describe("file picker", () => {
  it("hides native inputs with a visually-hidden class and labels them with buttons", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    function Harness() {
      const factory = useFactory(vi.fn(), "en");
      return <FactoryScreen factory={factory} ready={false} publish={vi.fn()} />;
    }
    const container = document.createElement("div");
    document.body.appendChild(container);
    await act(async () => createRoot(container).render(<Harness />));
    const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'));
    expect(inputs).toHaveLength(2);
    for (const input of inputs) {
      expect(input.className).toContain("app-vh");
      expect(input.hidden).toBe(false);
      expect(input.closest("label.app-pick")).not.toBeNull();
    }
    expect(inputs[0]!.hasAttribute("webkitdirectory")).toBe(true);
    expect(inputs[1]!.hasAttribute("webkitdirectory")).toBe(false);
    expect(inputs[0]!.closest("label")!.textContent).toBe("Choose a folder");
    expect(inputs[1]!.closest("label")!.textContent).toBe("Choose Markdown files");
    expect(container.textContent).toContain("Drop a folder or Markdown files here");
    expect(container.textContent).toContain("Try with the sample GBrain");
  });
});
