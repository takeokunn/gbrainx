// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pack } from "../../packages/core/src/index";
import { FactoryScreen, useFactory } from "./factory";
import type { Lang } from "./i18n";

let root: Root | undefined;
let container: HTMLElement;
beforeEach(() => { vi.useFakeTimers(); (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.useRealTimers(); });

type Published = { draft: Pack };
async function mount(lang: Lang, published: Published[] = []) {
  let factory!: ReturnType<typeof useFactory>;
  function Harness() {
    factory = useFactory(vi.fn(), lang);
    return <FactoryScreen factory={factory} ready onStartOver={factory.reset} publish={(draft) => published.push({ draft })} />;
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<Harness />));
  return { factory: () => factory };
}
const button = (label: string) => Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes(label))!;
const runSeconds = (seconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });

describe("step 1", () => {
  it("is one drop area with the two pickers and the sample, and nothing else in the memory panel", async () => {
    await mount("en");
    const box = container.querySelector('[data-testid="upload-box"]')!;
    const inputs = Array.from(box.querySelectorAll<HTMLInputElement>('input[type="file"]'));
    expect(inputs).toHaveLength(2);
    for (const input of inputs) {
      expect(input.className).toContain("app-vh");
      expect(input.closest("label.app-pick")).not.toBeNull();
    }
    expect(inputs[0].hasAttribute("webkitdirectory")).toBe(true);
    expect(inputs[1].hasAttribute("webkitdirectory")).toBe(false);
    expect(inputs[0].closest("label")!.textContent).toBe("Choose a folder");
    expect(inputs[1].closest("label")!.textContent).toBe("Choose Markdown files");
    expect(box.textContent).toContain("Try with the sample GBrain");
    expect(box.closest("section")!.querySelectorAll("button, input, label")).toHaveLength(box.querySelectorAll("button, input, label").length);
    expect(container.querySelector('[data-testid="review-screen"]')).toBeNull();
    const center = Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes("Load your GBrain to start"))!;
    expect(center.disabled).toBe(true);
  });

  it("shows a visible message and stays on step 1 when no Markdown is found", async () => {
    const { factory } = await mount("en");
    await act(async () => { await factory().loadSelected([new File(["x"], "photo.png")]); });
    expect(container.querySelector('[data-testid="load-error"]')?.textContent).toBe("No Markdown files found.");
    expect(container.querySelector('[data-testid="upload-box"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="review-screen"]')).toBeNull();
  });
});

const NAMES_NOTE = {
  en: "Names written in kept pages are not redacted automatically. Check the kept pages' text before publishing.",
  ja: "残すページに書かれた名前は自動では伏せ字になりません。公開する前に、残すページの本文を確認してください。",
} as const;

describe.each([["en", "Confirm and publish", "Verified"], ["ja", "確認して出品する", "検証済み"]] as const)("sample run in %s", (lang, confirm, done) => {
  it("runs the four gates by itself, then publishes a secret-free pack on one click", async () => {
    const published: Published[] = [];
    await mount(lang, published);
    await act(async () => button(lang === "en" ? "Try with the sample GBrain" : "サンプルの GBrain で試す").click());
    const screen = () => container.querySelector('[data-testid="review-screen"]')!;
    expect(screen().getAttribute("data-phase")).toBe("running");
    expect(Array.from(container.querySelectorAll("[data-gate]")).map((gate) => gate.getAttribute("data-status"))[0]).toBe("running");
    await runSeconds(2.5);
    expect(screen().getAttribute("data-phase")).toBe("running");
    await runSeconds(2.5);
    expect(screen().getAttribute("data-phase")).toBe("ready");
    expect(Array.from(container.querySelectorAll("[data-gate]")).map((gate) => gate.getAttribute("data-status"))).toEqual(["passed", "passed", "passed", "passed"]);
    expect(container.textContent).toContain(done);
    expect(container.querySelector('[data-card="scrub"] [data-testid="scrub-names-note"]')?.textContent).toBe(NAMES_NOTE[lang]);
    // No manual pipeline buttons remain.
    const labels = Array.from(container.querySelectorAll("button")).map((element) => element.textContent);
    for (const gone of ["Classify", "Keep all remaining", "Compile & verify", "Create pack", "分類する", "パックを作る"]) expect(labels.some((label) => label?.includes(gone))).toBe(false);
    const publish = button(confirm);
    expect(publish.disabled).toBe(false);
    await act(async () => publish.click());
    expect(published).toHaveLength(1);
    const text = JSON.stringify(published[0].draft);
    for (const secret of ["sk_live_EXAMPLE0", "internal.corp.local", "reader@example.test"]) expect(text).not.toContain(secret);
  });
});

it("re-runs gates 2 to 4 when a paragraph is toggled and keeps what the author typed", async () => {
  await mount("en");
  await act(async () => button("Try with the sample GBrain").click());
  await runSeconds(6);
  const symptom = () => container.querySelector<HTMLTextAreaElement>('[data-testid="distill-symptom"]')!;
  const type = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(symptom(), value);
    symptom().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await type("A retry charges the customer twice.");
  await runSeconds(1);
  expect(symptom().value).toBe("A retry charges the customer twice.");
  const card = container.querySelector('[data-testid="paragraph-oncall-rotation#1"]')!;
  await act(async () => Array.from(card.querySelectorAll("button")).find((element) => element.textContent === "Keep")!.click());
  expect(container.querySelector('[data-testid="review-screen"]')!.getAttribute("data-phase")).toBe("running");
  await runSeconds(2);
  expect(container.querySelector('[data-testid="review-screen"]')!.getAttribute("data-phase")).toBe("ready");
  expect(symptom().value).toBe("A retry charges the customer twice.");
  expect(Array.from(card.querySelectorAll("button")).find((element) => element.textContent === "Keep")!.getAttribute("aria-pressed")).toBe("true");
  expect(button("Confirm and publish").disabled).toBe(false);
});

it("says before the click that Keep changes nothing, then counts the kept-but-isolated paragraph in the pack line", async () => {
  await mount("en");
  await act(async () => button("Try with the sample GBrain").click());
  await runSeconds(6);
  const card = () => container.querySelector('[data-testid="paragraph-oncall-rotation#1"]')!;
  expect(card().textContent).toContain("Keeping changes nothing");
  expect(card().querySelector(".app-phrase")?.textContent).toBe("Keeping changes nothing: no kept page links to this one.");
  const packLines = () => Array.from(container.querySelectorAll("div")).filter((element) => element.children.length === 0).map((element) => element.textContent ?? "");
  expect(packLines().some((line) => /^\d+ paragraphs left out$/.test(line))).toBe(true);
  await act(async () => Array.from(card().querySelectorAll("button")).find((element) => element.textContent === "Keep")!.click());
  await runSeconds(2);
  expect(card().textContent).toContain("stays out of the pack");
  expect(card().querySelector(".app-phrase")?.textContent).toBe("Not linked to another kept page, so it stays out of the pack.");
  expect(card().textContent).not.toContain("Keeping changes nothing");
  expect(container.textContent).toMatch(/\d+ paragraphs left out \(1 marked Keep but dropped for having no links\)/);
});
