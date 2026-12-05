import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { demoDict } from "./dict";

const dict = demoDict("ja");
const status = (page: Page) => page.getByRole("status").and(page.locator(":not([data-testid])"));
const storedLedger = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).ledger as { packId: string; result: string }[]);

// One click loads the sample and the factory runs the four gates by itself; the pack is named after the brain.
async function preparePack(page: Page) {
  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.locator('[data-testid="review-screen"][data-phase="ready"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "確認して出品する" })).toBeEnabled();
}

test("every app step fits a 390px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app?lang=ja");
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await fits();
  await preparePack(page);
  await fits();
  await page.getByRole("button", { name: "確認して出品する" }).click();
  await fits();
  await page.getByRole("button", { name: "購入する" }).click();
  await page.getByRole("button", { name: `${dict.toEarn} →` }).click();
  await fits();
});

test("sample pack can be published, found, purchased, and earned from", async ({ page }) => {
  await page.goto("/app?lang=ja");
  // Once remained disabled on the public deployment; the cause is unknown and three subsequent full runs passed.
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();

  await preparePack(page);
  await page.getByRole("button", { name: "確認して出品する" }).click();
  await expect(status(page)).toHaveText("パックを出品しました。");
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: dict.viewsLabel }).locator('[aria-current="step"]')).toHaveText(dict.tabAgent);

  // The step opens with the search already run: the result line is there and "Buy" is the only primary button.
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  await expect(page.getByText(/Payment retries · \$0\.50 · 一致度 \d+% · 秘密 0件/)).toBeVisible();
  await expect(page.getByRole("button", { name: "購入する" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: dict.importBtn })).toHaveCount(0);
  await page.getByRole("button", { name: "購入する" }).click();
  await expect(page.getByText('gbrainx.buy("payment-retries")')).toBeVisible();
  const toEarn = page.getByRole("button", { name: `${dict.toEarn} →` });
  await expect(toEarn).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "購入する" })).toHaveCount(0);
  // The result is recorded without anyone pressing Solved.
  expect((await storedLedger(page)).map((tx) => [tx.packId, tx.result])).toEqual([["payment-retries", "solved"]]);

  const brainZipPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: dict.importBtn }).click();
  const brainZip = await brainZipPromise;
  await expect(page.getByRole("button", { name: dict.importDone })).toBeDisabled();
  expect(brainZip.suggestedFilename()).toBe("payment-retries-gbrain.zip");
  expect(await brainZip.failure()).toBeNull();
  const archive = await brainZip.path();
  const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n");
  expect(entries).toContain("payment-retries/index.md");
  expect(entries.length).toBeGreaterThan(1);
  const index = execFileSync("unzip", ["-p", archive, "payment-retries/index.md"], { encoding: "utf8" });
  expect(index).toContain("source: gbrainx");
  expect(index).toContain("license: personal-use");
  for (const entry of entries) {
    expect(entry).toMatch(/^payment-retries\/[^/]+\.md$/);
    const content = execFileSync("unzip", ["-p", archive, entry], { encoding: "utf8" });
    const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    expect(frontmatter).not.toBeNull();
    expect(frontmatter![1]).toMatch(/^source:\s*gbrainx\s*$/m);
    expect(frontmatter![1]).toMatch(/^license:\s*personal-use\s*$/m);
    if (!entry.endsWith("/index.md")) expect(index).toContain(`[[${entry.split("/").at(-1)!.slice(0, -3)}]]`);
  }
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("payment-retries.zip");
  expect(await download.failure()).toBeNull();

  await toEarn.click();
  await expect(page.getByTestId("earn-balance")).toHaveText("$13.81");
  await expect(page.getByTestId("earn-uses")).toHaveText("87");
  await expect(page.getByRole("navigation", { name: dict.viewsLabel }).locator('[aria-current="step"]')).toHaveText(dict.tabEarn);
  await page.reload();
  expect((await storedLedger(page)).map((tx) => tx.result)).toEqual(["solved"]);
});

test("invalid stored data is backed up before recovery and remains available after a new publish", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gbrainx:v1", "invalid store"));
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("status")).toHaveText("以前の保存データを退避し、初期状態から始めました。");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1:backup:1"))).toBe("invalid store");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).packs)).toBeInstanceOf(Array);
  await preparePack(page);
  await page.getByRole("button", { name: "確認して出品する" }).click();
  await expect(status(page)).toHaveText("パックを出品しました。");
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1:backup:1"))).toBe("invalid store");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).packs.some((p: { author: string }) => p.author === "you"))).toBe(true);
});

test("publishing the same brain twice lists a second pack under a new ID and buys the new one", async ({ page }) => {
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  const ids = () => page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).packs.filter((p: { author: string }) => p.author === "you").map((p: { id: string }) => p.id));
  await preparePack(page);
  await page.getByRole("button", { name: "確認して出品する" }).click();
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  expect(await ids()).toEqual(["payment-retries"]);
  // Start over keeps the store: the first listing stays and the new pack gets its own ID.
  await page.getByRole("button", { name: "最初からやり直す" }).click();
  await expect(page.getByTestId("upload-box")).toBeVisible();
  await preparePack(page);
  await page.getByRole("button", { name: "確認して出品する" }).click();
  await expect(page.getByText('gbrainx.search("')).toBeVisible();
  expect(await ids()).toEqual(["payment-retries", "payment-retries-2"]);
  await page.getByRole("button", { name: "購入する" }).click();
  await expect(page.getByRole("button", { name: `${dict.toEarn} →` })).toBeVisible({ timeout: 10_000 });
  expect((await storedLedger(page)).map((tx) => tx.packId)).toEqual(["payment-retries-2"]);
});
