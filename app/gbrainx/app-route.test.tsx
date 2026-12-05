// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialStore } from "../../packages/core/src/index";
import Gbrainx from "../routes/gbrainx";

const CJK = /[぀-ヿ一-鿿]/;

afterEach(() => { document.body.innerHTML = ""; window.localStorage.clear(); vi.useRealTimers(); });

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
  vi.useFakeTimers();
  const { container, root } = await render("/app");
  const click = async (label: string) => act(async () => { Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes(label))!.click(); });
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Try with the sample GBrain");
  expect(CJK.test(visibleText(container))).toBe(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  expect(container.querySelector('[data-testid="review-screen"]')).not.toBeNull();
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Confirm and publish");
  expect(container.textContent).toContain("gbrainx.search(");
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("Buy");
  await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
  expect(CJK.test(visibleText(container))).toBe(false);
  await click("See earnings");
  expect(container.querySelector("h1")?.textContent).toBe("Earnings");
  expect(CJK.test(visibleText(container))).toBe(false);
  await act(async () => root.unmount());
});

it("switches to Japanese with the JA button", async () => {
  const { container, root } = await render("/app");
  expect(container.textContent).not.toContain("フォルダを選ぶ");
  await act(async () => { Array.from(container.querySelectorAll("button")).find((element) => element.textContent === "JA")!.click(); });
  expect(container.textContent).toContain("フォルダを選ぶ");
  await act(async () => root.unmount());
});

it("renders Japanese with ?lang=ja", async () => {
  const { container, root } = await render("/app?lang=ja");
  expect(container.textContent).toContain("フォルダを選ぶ");
  await act(async () => root.unmount());
});

it("Start over on Earnings returns the wallet, the ledger and the packs to the initial store", async () => {
  vi.useFakeTimers();
  const { container, root } = await render("/app");
  const click = async (label: string) => act(async () => { Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes(label))!.click(); });
  const stored = () => JSON.parse(window.localStorage.getItem("gbrainx:v1")!) as ReturnType<typeof createInitialStore>;
  await click("Try with the sample GBrain");
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  await click("Confirm and publish");
  await click("Buy");
  await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
  await click("See earnings");
  expect(stored().ledger).toHaveLength(1);
  await click("Start over");
  const initial = createInitialStore();
  expect(stored().ledger).toEqual([]);
  expect(stored().sessions).toEqual([]);
  expect(stored().wallet).toEqual(initial.wallet);
  expect(stored().packs.map((pack) => pack.id)).toEqual(initial.packs.map((pack) => pack.id));
  expect(container.querySelector('[data-testid="upload-box"]')).not.toBeNull();
  await act(async () => root.unmount());
});
