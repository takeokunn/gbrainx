// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FactoryScreen, useFactory } from "./factory";

afterEach(() => { document.body.innerHTML = ""; });

it.each([
  ["en", 2, "The effect check needs 3–5 search terms (now 2)."],
  ["ja", 1, "効果測定には検索語が 3〜5 個必要です（現在 1 個）。"],
] as const)("explains the search-term condition of the effect gate in %s", async (lang, count, text) => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  function Harness({ n }: { n: number }) {
    const factory = useFactory(vi.fn(), lang);
    const distilled = { fields: { symptom: [], cause: [], fix: [], avoid: [], verify: [] }, errorSignatures: Array.from({ length: n }, (_, i) => `term ${i}`), sourceIds: [], nodes: [] };
    return <FactoryScreen factory={{ ...factory, state: { ...factory.state, distilled } }} ready={false} publish={() => {}} />;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<Harness n={count} />));
  expect(container.querySelector('[data-testid="evaluation-search-terms-hint"]')?.textContent).toContain(text);
  await act(async () => root.render(<Harness n={3} />));
  expect(container.querySelector('[data-testid="evaluation-search-terms-hint"]')).toBeNull();
  await act(async () => root.unmount());
});
