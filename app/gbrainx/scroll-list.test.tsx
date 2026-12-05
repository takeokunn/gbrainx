// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { ScrollList } from "./scroll-list";

it("renders a bounded batch and reveals more items on request", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  const items = Array.from({ length: 1000 }, (_, i) => i);
  await act(async () => root.render(<ScrollList label="項目" items={items} render={(item) => <p key={item}>{item}</p>} />));
  const region = container.querySelector('[role="region"][aria-label="項目"]')!;
  expect(region.getAttribute("tabindex")).toBe("0");
  expect(region.querySelectorAll("p")).toHaveLength(40);
  await act(async () => region.querySelector("button")!.click());
  expect(region.querySelectorAll("p")).toHaveLength(80);
  await act(async () => root.unmount());
});
