// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it } from "vitest";
import Gbrainx from "../routes/gbrainx";

const CJK = /[぀-ヿ一-鿿]/;

afterEach(() => { document.body.innerHTML = ""; window.localStorage.clear(); });

async function render(url: string) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const router = createMemoryRouter([{ path: "/app", element: <Gbrainx /> }], { initialEntries: [url] });
  await act(async () => root.render(<RouterProvider router={router} />));
  return { container, root };
}

function visibleText(container: HTMLElement) {
  const attrs = Array.from(container.querySelectorAll("[aria-label],[title],[placeholder]")).flatMap((element) => ["aria-label", "title", "placeholder"].map((name) => element.getAttribute(name) ?? ""));
  return `${container.textContent}\n${attrs.join("\n")}`;
}

it("renders no Japanese text in English across the tabs, including the sample flow", async () => {
  const { container, root } = await render("/app");
  const click = async (label: string) => act(async () => { Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes(label))!.click(); });
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Try with the sample GBrain");
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Classify");
  expect(container.textContent).toContain("Paragraph review");
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Claude Code");
  await click("Search");
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Earnings");
  expect(CJK.test(visibleText(container))).toBe(false);
  await act(async () => root.unmount());
});

it("switches to Japanese with the JA button", async () => {
  const { container, root } = await render("/app");
  expect(container.textContent).not.toContain("4ゲート");
  await act(async () => { Array.from(container.querySelectorAll("button")).find((element) => element.textContent === "JA")!.click(); });
  expect(container.textContent).toContain("4ゲート");
  await act(async () => root.unmount());
});

it("renders Japanese with ?lang=ja", async () => {
  const { container, root } = await render("/app?lang=ja");
  expect(container.textContent).toContain("4ゲート");
  expect(container.textContent).toContain("GBrain フォルダを選択");
  await act(async () => root.unmount());
});
