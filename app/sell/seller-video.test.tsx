// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Seller } from "./seller";

it("keeps the video open when the language changes", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<Seller lang="en" onLang={() => {}} />));
    const button = [...container.querySelectorAll("button")].find(node => node.textContent === "Watch video");
    expect(button).toBeDefined();
    await act(async () => button!.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => root.render(<Seller lang="ja" onLang={() => {}} />));
    expect(container.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe("動画を見る");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
