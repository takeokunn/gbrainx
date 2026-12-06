import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
  await expect(page.locator("[data-card='scrub']").getByText("残すページに書かれた名前は自動では伏せ字になりません。公開する前に、残すページの本文を確認してください。")).toBeVisible();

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
  // The upload summary makes the memory card taller; Confirm and publish still sits in the first 1440x900 viewport.
  const confirm = (await page.getByRole("button", { name: WORDS.en.confirm }).boundingBox())!;
  expect(confirm.y + confirm.height).toBeLessThanOrEqual(900);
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
  await expect(page.locator("[data-card='scrub']").getByText("Names written in kept pages are not redacted automatically. Check the kept pages' text before publishing.")).toBeVisible();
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
  await expect(card).toContainText("keep · dropped, no links");
  await expect(card).not.toContainText("keep · reviewed");
  await expect(page.getByText(/paragraphs left out \(1 marked Keep but dropped for having no links\)/)).toBeVisible();
});

test("a Keep dropped for having no links is tagged so in Japanese too", async ({ page }) => {
  await open(page, "ja");
  await page.getByRole("button", { name: SAMPLE.ja }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const card = page.getByTestId("paragraph-oncall-rotation#1");
  await card.getByRole("button", { name: "残す" }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("残す · リンクがなく除外");
});

const dots = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[role="img"] span')].map((dot) => Math.round(dot.getBoundingClientRect().width)));

test("the cards wait for the gates, the progress dot follows /demo, and the decision model is the same everywhere", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(page.getByTestId("review-screen")).toHaveAttribute("data-phase", "running");
  const card = page.getByTestId("paragraph-oncall-rotation#1");
  await expect(card).toHaveCount(0);
  // The step advances when the gates finish, as in /demo.
  expect(await dots(page)).toEqual([24, 6, 6, 6]);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => dots(page)).toEqual([6, 24, 6, 6]);

  // The recommendation already counts as a decision: nothing is left to review and the tag says so.
  await expect(card).toContainText("Recommended: drop");
  await expect(page.getByText("1 on recommendation · 0 chosen by you")).toBeVisible();
  const drop = card.getByRole("button", { name: "Drop" });
  const keep = card.getByRole("button", { name: "Keep" });
  await expect(drop).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: WORDS.en.confirm })).toBeEnabled();

  // Clicking records the author's own choice and the counter, tag and button agree.
  await drop.click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText("drop · reviewed");
  await expect(page.getByText("0 on recommendation · 1 chosen by you")).toBeVisible();
  await expect(page.getByRole("button", { name: WORDS.en.confirm })).toBeEnabled();
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  // This page has no link to a kept page, so the finished run drops it and the tag says so.
  await expect(card).toContainText("keep · dropped, no links");

  // Only Confirm and publish is a primary action: the done pill is faded and the chosen side is light.
  const styles = await page.evaluate(() => {
    const read = (button: Element) => { const style = getComputedStyle(button); return { background: style.backgroundColor, opacity: Number(style.opacity), disabled: (button as HTMLButtonElement).disabled }; };
    const buttons = [...document.querySelectorAll("button")];
    const pill = buttons.find((button) => /^Verified/.test(button.textContent ?? ""));
    const chosen = buttons.find((button) => button.getAttribute("aria-pressed") === "true" && button.closest("[data-testid^=paragraph-]"));
    return { pill: pill && read(pill), chosen: chosen && read(chosen) };
  });
  expect(styles.pill?.disabled).toBe(true);
  expect(styles.pill!.opacity).toBeLessThan(1);
  expect(styles.chosen!.background).not.toBe("rgb(6, 37, 68)");
});

test("publishing keeps no page text in the store", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).brain.pages.length)).toBe(0);
});

test("Start over from Earnings starts a fresh run: the second purchase ends at the same balance with one ledger row", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await buyAndOpenEarnings(page, "en");
  const balance = await page.getByTestId("earn-balance").textContent();
  expect((await ledger(page)).map((tx) => [tx.packId, tx.result])).toEqual([["payment-retries", "solved"]]);
  await page.getByRole("button", { name: "Start over" }).click();
  expect(await ledger(page)).toEqual([]);
  await expect(page.getByTestId("upload-box")).toBeVisible();
  await expect(page.getByRole("navigation").locator('[aria-current="step"]')).toHaveText(demoDict("en").tabFactory);
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await buyAndOpenEarnings(page, "en");
  // Start over returns the store to its initial state, so the second run repeats the first.
  expect((await ledger(page)).map((tx) => [tx.packId, tx.result])).toEqual([["payment-retries", "solved"]]);
  await expect(page.getByTestId("earn-balance")).toHaveText(balance!);
  await expect(page.getByRole("row").filter({ hasText: "Payment retries" })).toHaveCount(1);
});

test("dropping the sample folder on the upload box loads it", async ({ page }) => {
  await open(page, "en");
  const names = ["payment-retries", "stripe-idempotency", "webhook-dedupe", "customer-8812", "oncall-rotation", "standup-notes", "acme-checkout", "aws-prod-account"];
  const files = await Promise.all(names.map(async (name) => ({ name: `${name}.md`, text: await readFile(join(SAMPLE_DIR, `${name}.md`), "utf8") })));
  const transfer = await page.evaluateHandle((entries) => {
    const data = new DataTransfer();
    for (const entry of entries) data.items.add(new File([entry.text], entry.name, { type: "text/markdown" }));
    return data;
  }, files);
  await page.getByTestId("upload-box").dispatchEvent("drop", { dataTransfer: transfer });
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("upload-summary").getByTestId("upload-loaded")).toHaveText("8");
  await page.getByRole("button", { name: WORDS.en.confirm }).click();
  await buyAndOpenEarnings(page, "en");
});

test("the whole path works from the keyboard", async ({ page }) => {
  await open(page, "en");
  const tabTo = async (name: string) => {
    for (let step = 0; step < 80; step++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((label) => document.activeElement?.textContent?.trim() === label, name)) return;
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await tabTo(SAMPLE.en);
  await page.keyboard.press("Enter");
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tabTo(WORDS.en.confirm);
  await page.keyboard.press("Enter");
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tabTo("Buy");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: EARN.en })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tabTo(EARN.en);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("earn-balance")).toHaveText("$13.81");
});

test("two flagged paragraphs are decided on their own and both choices reach the pack", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-flagged-"));
  try {
    for (const name of ["payment-retries", "stripe-idempotency", "webhook-dedupe"]) await writeFile(join(directory, `${name}.md`), await readFile(join(SAMPLE_DIR, `${name}.md`), "utf8"));
    await writeFile(join(directory, "customer-0001.md"), "# Customer 0001\n\nThis fictional customer record tracks a support request about a checkout retry.\n\nFor escalation consult [[oncall-rotation]] and [[escalation-policy]] before sharing context.\n");
    await writeFile(join(directory, "oncall-rotation.md"), "# Oncall rotation\nThe oncall rotation tracks who responds to payment incidents during each shift.\n");
    await writeFile(join(directory, "escalation-policy.md"), "# Escalation policy\nThe escalation policy names who is paged first when a payment incident grows.\n");
    await open(page, "en");
    await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(directory);
    await expect(ready(page)).toBeVisible({ timeout: 15_000 });
    const first = page.getByTestId("paragraph-oncall-rotation#1");
    const second = page.getByTestId("paragraph-escalation-policy#1");
    await expect(first).toContainText("Recommended: drop");
    await expect(second).toContainText(/Recommended: (drop|keep)/);
    await expect(page.getByText("2 on recommendation · 0 chosen by you")).toBeVisible();
    await first.getByRole("button", { name: "Drop" }).click();
    await expect(ready(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("1 on recommendation · 1 chosen by you")).toBeVisible();
    await expect(first).toContainText("drop · reviewed");
    await expect(second).toContainText(/Recommended: (drop|keep)/);
    await second.getByRole("button", { name: "Keep" }).click();
    await expect(ready(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("0 on recommendation · 2 chosen by you")).toBeVisible();
    // No kept page links to this one, so the run drops the Keep and the tag says so.
    await expect(second).toContainText("keep · dropped, no links");
    await expect(first).toContainText("drop · reviewed");
    await expect(page.getByRole("button", { name: WORDS.en.confirm })).toBeEnabled();
    await page.getByRole("button", { name: WORDS.en.confirm }).click();
    await buyAndOpenEarnings(page, "en");
    expect((await ledger(page)).map((tx) => tx.result)).toEqual(["solved"]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the Confirm and publish focus ring stands out from the navy pack card", async ({ page }) => {
  await open(page, "en");
  await page.getByRole("button", { name: SAMPLE.en }).click();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const confirm = page.getByRole("button", { name: WORDS.en.confirm });
  await confirm.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(confirm).toBeFocused();
  const ring = await confirm.evaluate((button) => { const style = getComputedStyle(button); return { color: style.outlineColor, style: style.outlineStyle, width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset), card: getComputedStyle(button.closest("[data-pack]")!).backgroundColor }; });
  expect(ring.card).toBe("rgb(6, 37, 68)");
  expect(ring.style).toBe("solid");
  expect(ring.color).not.toBe(ring.card);
  expect(ring.color).toBe("rgb(255, 255, 255)");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(ring.offset).toBeGreaterThan(0);
});

test("the hidden file inputs are named in both languages", async ({ page }) => {
  for (const [lang, files] of [["en", "Choose Markdown files"], ["ja", "Markdown ファイルを選ぶ"]] as const) {
    await open(page, lang);
    await expect(page.locator('input[type="file"][aria-label]')).toHaveCount(2);
    await expect(page.getByRole("button", { name: WORDS[lang].folder, exact: true })).toHaveAttribute("type", "file");
    await expect(page.getByRole("button", { name: files, exact: true })).toHaveAttribute("type", "file");
  }
});

// "In the first viewport" means every gate's box lies between the top of the viewport and its height without scrolling.
for (const [width, height] of [[1440, 900], [390, 844]] as const) test(`with about 100 pages the chip list scrolls inside its card and the gates stay in the first viewport (${width}px)`, async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-hundred-"));
  try {
    const topics = ["cache-invalidation", "circuit-breaker", "db-migration", "rate-limiting", "retry-backoff", "queue-consumer", "feature-flags", "connection-pool", "schema-registry", "load-shedding"];
    const ids = topics.flatMap((topic) => Array.from({ length: 10 }, (_, index) => `${topic}-${index}`));
    await Promise.all(ids.map((id, index) => writeFile(join(directory, `${id}.md`), `# ${id}\n\n## symptom\nRequests to ${id} fail under load.\n\n## fix\nAdd a bounded retry for ${id}. See [[${ids[(index + 1) % ids.length]}]].\n`)));
    await page.setViewportSize({ width, height });
    await open(page, "en");
    await page.getByLabel(WORDS.en.folder, { exact: true }).setInputFiles(directory);
    await expect(ready(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("upload-summary").getByTestId("upload-loaded")).toHaveText("100");
    const scroller = page.getByTestId("chip-scroll");
    const box = await scroller.evaluate((element) => ({ client: element.clientHeight, scroll: element.scrollHeight, overflow: getComputedStyle(element).overflowY, tabIndex: element.tabIndex }));
    expect(box.client).toBeLessThanOrEqual(280);
    expect(box.scroll).toBeGreaterThan(box.client);
    expect(box.overflow).toBe("auto");
    expect(box.tabIndex).toBe(0);
    await expect(scroller).toHaveAccessibleName("Pages in your GBrain");
    const gates = await page.locator("[data-gate]").evaluateAll((items) => items.map((item) => { const rect = item.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom }; }));
    expect(gates).toHaveLength(4);
    for (const gate of gates) {
      expect(gate.top).toBeGreaterThanOrEqual(0);
      expect(gate.bottom).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    // The chips past the visible rows are still reached with Tab, and the list scrolls to show them.
    await scroller.focus();
    for (let step = 0; step < 8; step++) await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => { const active = document.activeElement!; const list = document.querySelector("[data-testid=chip-scroll]")!; const a = active.getBoundingClientRect(); const b = list.getBoundingClientRect(); return { inList: list.contains(active), visible: a.top >= b.top - 1 && a.bottom <= b.bottom + 1, scrolled: list.scrollTop }; });
    expect(focused).toEqual({ inList: true, visible: true, scrolled: expect.any(Number) });
    expect(focused.scrolled).toBeGreaterThan(0);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
