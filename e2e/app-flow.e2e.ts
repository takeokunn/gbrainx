import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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
const ready = (page: Page) => page.locator('[data-testid="review-screen"][data-phase="ready"]');

test("the sample runs by itself, a yellow paragraph can be toggled, and one click publishes it to the Agent view", async ({ page }) => {
  await open(page, "ja");
  await page.getByRole("tab", { name: "収益" }).click();
  const earnings = page.getByTestId("earnings-balance");
  const before = await earnings.textContent();
  expect(before).toMatch(/\$\d+\.\d{2}/);
  await page.getByRole("tab", { name: "ファクトリー" }).click();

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
  const terms = (await page.getByTestId("distill-search-terms").inputValue()).split("\n").filter(Boolean);

  // Click 2: Confirm and publish creates the pack, lists it and shows the Agent view.
  await page.getByRole("button", { name: WORDS.ja.confirm }).click();
  await expect(page.getByRole("tab", { name: "Claude Code" })).toHaveAttribute("aria-selected", "true");
  await page.getByLabel("検索", { exact: true }).fill(terms[0]);
  await page.getByRole("button", { name: "検索する" }).click();
  const result = page.getByRole("listitem").filter({ hasText: "Payment retries" });
  await expect(result).toBeVisible();
  await result.getByRole("button", { name: "購入する" }).click();
  const downloadPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("payment-retries.zip");
  expect(await download.failure()).toBeNull();
  const archive = await download.path();
  const skillPath = ".claude/skills/payment-retries/SKILL.md";
  expect(execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n")).toEqual([skillPath]);
  const skill = execFileSync("unzip", ["-p", archive, skillPath], { encoding: "utf8" });
  expect(skill).toMatch(/^---\r?\n[\s\S]*?name: "payment-retries"[\s\S]*?\r?\n---\r?\n[\s\S]+$/);
  expect(skill).toContain("Import `orderKey` from `./pay-client.mjs`");
  for (const secret of ["sk_live_", "internal.corp.local", "@example.test"]) expect(skill).not.toContain(secret);
  const expected = (Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45).toFixed(2);
  await page.getByRole("tab", { name: "収益" }).click();
  await expect(earnings).toContainText(`$${expected}`);
});

test("the English run has search terms that are short keyword phrases and ends in a purchase", async ({ page }) => {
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
  await page.getByRole("button", { name: "Confirm and publish" }).click();
  await page.getByLabel("Search", { exact: true }).fill(lines[0]);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("listitem").filter({ hasText: "Payment retries" });
  await expect(result).toHaveCount(1);
  await result.getByRole("button", { name: "Buy" }).click();
  await expect(result.getByRole("button", { name: /Export skill/ })).toBeVisible();
  await page.screenshot({ path: process.env.E2E_SHOT_DIR ? `${process.env.E2E_SHOT_DIR}/default-terms-purchase.png` : undefined });
});

test("a real folder upload of samples/brain reaches the same publishable review screen", async ({ page }) => {
  await open(page, "en");
  await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(SAMPLE_DIR);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Confirm and publish" })).toBeEnabled();
  await expect(page.getByTestId("upload-summary").getByTestId("upload-loaded")).toHaveText("8");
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

for (const [lang, width] of [["en", 1440], ["en", 390], ["ja", 390]] as const) test(`the review screen fits the viewport (${lang}, ${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await open(page, lang);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await page.getByRole("button", { name: SAMPLE[lang] }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await expect(page.getByRole("button", { name: WORDS[lang].confirm })).toBeVisible();
});

test("the load confirmation is announced without pushing the panel down", async ({ page }) => {
  await open(page, "en");
  const top = () => page.locator("#panel-factory").evaluate((panel) => Math.round(panel.getBoundingClientRect().top));
  const before = await top();
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loaded 8 pages." })).toHaveCount(1);
  expect(await top()).toBe(before);
});

test("the Earnings heading is an h1 at the same position as the demo, without the demo-data badge", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("tab", { name: /Earnings/ }).click();
  const heading = page.getByRole("heading", { level: 1, name: "Earnings" });
  await expect(heading).toBeVisible();
  expect(Math.round((await heading.boundingBox())!.y)).toBe(100);
  await expect(page.getByText("Last 30 days")).toBeVisible();
  await expect(page.getByText("Demo test data")).toHaveCount(0);
});
