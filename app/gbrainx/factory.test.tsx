// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFactoryPack } from "./factory-state";
import { useFactory } from "./factory";

vi.mock("./factory-state", async (importOriginal) => ({
  ...await importOriginal<typeof import("./factory-state")>(),
  createFactoryPack: vi.fn(),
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
