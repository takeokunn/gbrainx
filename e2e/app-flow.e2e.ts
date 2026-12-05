import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { demoDict } from "./dict";

const SAMPLE_DIR = fileURLToPath(new URL("../samples/brain", import.meta.url));
const SAMPLE = { ja: "サンプルの GBrain で試す", en: "Try with the sample GBrain" } as const;
const WORDS = {
  ja: { reset: "初期状態に戻す", folder: "フォルダを選ぶ", confirm: "確認して出品する" },
  en: { reset: "Reset to initial state", folder: "Choose a folder", confirm: "Confirm and publish" },
} as const;

async function open(page: Page, lang: "ja" | "en") {
  await page.goto(`/app?lang=${lang}`);
  await expect(page.getByRole("button", { name: WORDS[lang].reset })).toBeEnabled();
}
const BUY = { ja: "購入する", en: "Buy" } as const;
const EARN = { ja: `${demoDict("ja").toEarn} →`, en: `${demoDict("en").toEarn} →` } as const;
const ready = (page: Page) => page.locator('[data-testid="review-screen"][data-phase="ready"]');


// Buy, wait for the session to play out and the result to be recorded, then go to Earnings; returns the clicks it took.
async function buyAndOpenEarnings(page: Page, lang: "ja" | "en") {
  await page.getByRole("button", { name: BUY[lang], exact: true }).click();
  const toEarn = page.getByRole("button", { name: EARN[lang] });
  await expect(toEarn).toBeVisible({ timeout: 10_000 });
  await toEarn.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
const ledger = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).ledger as { packId: string; result: string }[]);


test("the sample runs by itself, a yellow paragraph can be toggled, and the path ends in a purchase and Earnings", async ({ page }) => {
  await open(page, "ja");
  // Click 1: the sample. Nothing else is needed to reach the review screen.
  await page.getByRole("button", { name: SAMPLE.ja }).click();
  await expect(page.getByTestId("review-screen")).toHaveAttribute("data-phase", "running");
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  for (const gone of ["Classify", "分類する", "コンパイル＆検証", "パックを作る", "確認した"]) await expect(page.getByRole("button", { name: gone })).toHaveCount(0);

  const card = page.getByTestId("paragraph-oncall-rotation#1");
  const keep = card.getByRole("button", { name: "残す" });
  const drop = card.getByRole("button", { name: "外す" });
  await expect(drop).toHaveAttribute("aria-pressed", "true");
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await drop.click();
  await expect(drop).toHaveAttribute("aria-pressed", "true");
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });

  const symptom = page.getByTestId("distill-symptom");
  await symptom.fill("Retrying an order causes a duplicate charge.");
  await expect(ready(page)).toBeVisible();
  await expect(symptom).toHaveValue("Retrying an order causes a duplicate charge.");
  await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");

  // Click 2: Confirm and publish creates the pack and opens the buyer step with the search already run.
  await page.getByRole("button", { name: WORDS.ja.confirm }).click();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByRole("navigation").locator('[aria-current="step"]')).toHaveText(demoDict("ja").tabAgent);
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  await expect(page.getByRole("button", { name: BUY.ja, exact: true })).toHaveCount(1);

  // Click 3: Buy plays the session and records the result as solved; click 4 opens Earnings.
  await buyAndOpenEarnings(page, "ja");
  expect((await ledger(page)).map((tx) => [tx.packId, tx.result])).toEqual([["payment-retries", "solved"]]);
  await expect(page.getByTestId("earn-balance")).toHaveText("$13.81");
  await expect(page.getByTestId("earn-uses")).toHaveText("87");
  await expect(page.getByRole("row").filter({ hasText: "Payment retries" })).toBeVisible();
});

test("the Keep path and the English strings also end in a purchase and Earnings", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const terms = page.getByLabel("Search terms (one per line)");
  const lines = (await terms.inputValue()).split("\n");
  expect(lines.length).toBeGreaterThanOrEqual(3);
  expect(lines.length).toBeLessThanOrEqual(5);
  for (const line of lines) {
    expect(line.split(/\s+/).length).toBeLessThanOrEqual(4);
    expect(line).not.toMatch(/[\d\\/]/);
  }
  const keep = page.getByTestId("paragraph-oncall-rotation#1").getByRole("button", { name: "Keep" });
  await keep.click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: WORDS.en.confirm })).toBeEnabled();
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await expect(page.getByText(new RegExp(`gbrainx\\.search\\("${lines[0]}"\\)`))).toBeVisible();
  await expect(page.getByText(/Payment retries · \$0\.50 · Match \d+% · 0 secrets/)).toBeVisible();
  await buyAndOpenEarnings(page, "en");
  expect((await ledger(page)).map((tx) => tx.result)).toEqual(["solved"]);
  await expect(page.getByTestId("earn-balance")).toHaveText("$13.81");
  await page.screenshot({ path: process.env.E2E_SHOT_DIR ? `${process.env.E2E_SHOT_DIR}/earnings.png` : undefined });
});

test("a real folder upload of samples/brain goes through to the purchase and Earnings", async ({ page }) => {
  await open(page, "en");
  await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(SAMPLE_DIR);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("upload-summary").getByTestId("upload-loaded")).toHaveText("8");
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await buyAndOpenEarnings(page, "en");
  expect((await ledger(page)).map((tx) => tx.result)).toEqual(["solved"]);
});

for (const lang of ["ja", "en"] as const) test(`isolated pages are removed on their own (${lang})`, async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-connected-"));
  try {
    await writeFile(join(directory, "alpha.md"), "# Alpha\n\nA retry may cause a duplicate charge. See [[beta]].\n");
    await writeFile(join(directory, "beta.md"), "# Beta\n\nUse an idempotency key for the retry. See [[alpha]].\n");
    await writeFile(join(directory, "gamma.md"), "# Gamma\n\nA separate issue has no related pages.\n");
    await writeFile(join(directory, "delta.md"), "# Delta\n\nAn independent solution links [[epsilon]].\n");
    await writeFile(join(directory, "epsilon.md"), "# Epsilon\n\nRelated advice links [[delta]].\n");
    await open(page, lang);
    await page.getByLabel(WORDS[lang].folder, { exact: true }).setInputFiles(directory);
    await expect(page.getByTestId("review-screen")).toBeVisible();
    await expect(ready(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("pack-note")).not.toContainText(/gamma/);
    await expect(page.getByRole("button", { name: WORDS[lang].confirm })).toBeEnabled();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});


test("a folder without Markdown shows the error on step 1 and Start over returns to it", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-nomd-"));
  try {
    await writeFile(join(directory, "photo.png"), "x");
    await open(page, "en");
    await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(directory);
    await expect(page.getByTestId("load-error")).toHaveText("No Markdown files found.");
    await expect(page.getByTestId("upload-box")).toBeVisible();
    await expect(page.getByTestId("review-screen")).toHaveCount(0);
    await page.getByRole("button", { name: SAMPLE.en }).click();
    await expect(ready(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("upload-box")).toHaveCount(0);
    await page.getByTestId("start-over").click();
    await expect(page.getByTestId("upload-box")).toBeVisible();
    await expect(page.getByTestId("review-screen")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Load your GBrain to start" })).toBeDisabled();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("Start over on the buyer step returns to step 1 and the step indicator cannot be clicked", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  const indicator = page.getByRole("navigation").locator('[aria-current="step"]');
  await expect(indicator).toHaveText(demoDict("en").tabAgent);
  await expect(page.getByRole("navigation").getByRole("button")).toHaveCount(0);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByTestId("upload-box")).toBeVisible();
  await expect(indicator).toHaveText(demoDict("en").tabFactory);
});

for (const [lang, width] of [["en", 1440], ["en", 390], ["ja", 390]] as const) test(`every step fits the viewport (${lang}, ${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await open(page, lang);
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await fits();
  await page.getByRole("button", { name: SAMPLE[lang] }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await fits();
  await expect(page.getByRole("button", { name: WORDS[lang].confirm })).toBeVisible();
  await page.getByRole("button", { name: WORDS[lang].confirm }).click();
  await fits();
  await page.getByRole("button", { name: BUY[lang], exact: true }).click();
  await expect(page.getByRole("button", { name: EARN[lang] })).toBeVisible({ timeout: 10_000 });
  await fits();
  await page.getByRole("button", { name: EARN[lang] }).click();
  await fits();
});

test("the load confirmation is announced without pushing the panel down", async ({ page }) => {
  await open(page, "en");
  const top = () => page.locator("main > section").evaluate((panel) => Math.round(panel.getBoundingClientRect().top));
  const before = await top();
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loaded 8 pages." })).toHaveCount(1);
  expect(await top()).toBe(before);
});

test("the Earnings heading is an h1 at the same position as the demo and the figures are labelled as test data", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await buyAndOpenEarnings(page, "en");
  const heading = page.getByRole("heading", { level: 1, name: "Earnings" });
  await expect(heading).toBeVisible();
  expect(Math.round((await heading.boundingBox())!.y)).toBe(100);
  await expect(page.getByText("Last 30 days")).toBeVisible();
  await expect(page.getByText("Demo test data")).toHaveCount(1);
});

test("the gate count, the pack line and the Secrets removed rows come from the same list", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const rows = await page.locator("[data-card='scrub'] span[style*='line-through']").count();
  // A function word at the start of a sentence is not a name, so nothing is removed from the sample's kept text.
  expect(rows).toBe(0);
  await expect(page.getByText(`${rows} redactions · rescan 0`)).toBeVisible();
  await expect(page.getByText(`${rows} removed`)).toBeVisible();
  await expect(page.getByText("No secrets found in the kept text.")).toBeVisible();
});

test("a Keep that cannot change the pack says so before the click and after it", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const card = page.getByTestId("paragraph-oncall-rotation#1");
  await expect(card).toContainText("Keeping changes nothing");
  await card.getByRole("button", { name: "Keep" }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("stays out of the pack");
  await expect(page.getByText(/paragraphs left out \(1 marked Keep but dropped for having no links\)/)).toBeVisible();
});
