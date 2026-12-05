import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { demoDict } from "./dict";

async function preparePack(page: Page, title?: string) {
  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.getByText("8 ページ", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "分類する" }).click();
  const pending = page.getByTestId("paragraph-review-pending");
  await expect(pending.first()).toBeVisible();
  while (await pending.count()) await pending.first().getByRole("button", { name: "外す" }).click();
  for (const id of ["acme-checkout#1", "acme-checkout#2", "aws-prod-account#1"]) {
    await page.getByTestId(`paragraph-${id}`).getByRole("button", { name: "外す" }).click();
  }
  await page.getByRole("button", { name: "コンパイル＆検証" }).click();
  await expect(page.getByTestId("gate-prune")).toHaveAttribute("data-status", "passed");
  const distill = page.getByTestId("gate-distill");
  for (const [field, text] of [
    ["symptom", "Retrying an order causes a duplicate charge."],
    ["cause", "A retry is treated as a separate request."],
    ["fix", "Use orderKey(order) for idempotency."],
    ["avoid", "Check event.id before processing a webhook."],
    ["verify", "Two requests for one order produce one charge."],
  ]) await distill.getByTestId(`distill-${field}`).fill(text);
  await page.getByLabel("検索語（改行区切り）").fill("duplicate charge\ndouble charge\nrepeated payment");
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByLabel("テスト名（改行区切り）").fill("prevents duplicate order charges");
  await page.getByTestId("evaluation-keywords").fill("orderKey, event.id");
  await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");
  if (title) await page.getByLabel("パック名").fill(title);
  const redactions = page.getByTestId("gate-scrub");
  await expect(redactions).toContainText("出品物の伏せ字 2 件");
  await expect(redactions).toContainText("ページ stripe-idempotency");
  await expect(redactions).toContainText("[REDACTED_NAME_1]");
  await page.getByRole("button", { name: "確認した" }).click();
}

test("all app tabs fit a 390px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app?lang=ja");
  for (const name of ["ファクトリー", "Claude Code", "収益"]) {
    await page.getByRole("tab", { name }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test("sample pack can be published, found, purchased, and earned from", async ({ page }) => {
  await page.goto("/app?lang=ja");
  // Once remained disabled on the public deployment; the cause is unknown and three subsequent full runs passed.
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  await page.getByRole("tab", { name: "収益" }).click();
  const earnings = page.getByText(/^作者収益 \$/);
  const before = await earnings.textContent();
  expect(before).toMatch(/^作者収益 \$\d+\.\d{2}$/);
  await page.getByRole("tab", { name: "ファクトリー" }).click();

  await preparePack(page, "E2E Duplicate Charge Prevention");
  await page.getByRole("button", { name: "パックを作る" }).click();
  await page.getByRole("button", { name: "出品する" }).click();
  await expect(page.getByRole("status").and(page.locator(":not([data-testid])"))).toHaveText("パックを出品しました。");

  const published = await page.evaluate(() => localStorage.getItem("gbrainx:v1"));
  await page.getByRole("button", { name: "出品する" }).click();
  await expect(page.getByRole("status").and(page.locator(":not([data-testid])"))).toHaveText("同じ ID のパックが既にあります。別のパック名を指定してください。");
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1"))).toBe(published);

  const secondTab = await page.context().newPage();
  await secondTab.goto("/app?lang=ja");
  await expect(secondTab.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  await secondTab.getByRole("tab", { name: "収益" }).click();
  const secondEarnings = secondTab.getByText(/^作者収益 \$/);
  await expect(secondEarnings).toHaveText(before!);

  await page.getByRole("tab", { name: "Claude Code" }).click();
  await page.getByLabel("検索", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "検索する" }).click();
  const result = page.getByRole("listitem").filter({ hasText: "E2E Duplicate Charge Prevention" });
  await expect(result).toBeVisible();
  await expect(result.getByRole("button", { name: "スキルを書き出す" })).toBeDisabled();
  const expectedEarnings = `作者収益 $${(Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45).toFixed(2)}`;
  const started = performance.now();
  await result.getByRole("button", { name: "購入する" }).click();
  await expect(secondEarnings).toHaveText(expectedEarnings, { timeout: 1000 });
  expect(performance.now() - started).toBeLessThanOrEqual(1000);
  await expect(result.getByRole("button", { name: "スキルを書き出す" })).toBeEnabled();
  const outcome = result.getByTestId("transaction-result");
  await expect(outcome).toContainText("実行中");
  await outcome.getByRole("button", { name: "解決", exact: true }).click();
  await expect(outcome.getByRole("button", { name: "解決", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status")).toHaveText("利用結果を保存しました。");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).ledger.find((tx: { packId: string }) => tx.packId === "e2e-duplicate-charge-prevention")?.result)).toBe("solved");
  const brainZipPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: demoDict("ja").importBtn }).click();
  const brainZip = await brainZipPromise;
  await expect(result.getByRole("button", { name: demoDict("ja").importDone })).toBeDisabled();
  expect(brainZip.suggestedFilename()).toBe("e2e-duplicate-charge-prevention-gbrain.zip");
  expect(await brainZip.failure()).toBeNull();
  const archive = await brainZip.path();
  const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n");
  expect(entries).toContain("e2e-duplicate-charge-prevention/index.md");
  expect(entries.length).toBeGreaterThan(1);
  const index = execFileSync("unzip", ["-p", archive, "e2e-duplicate-charge-prevention/index.md"], { encoding: "utf8" });
  expect(index).toContain("source: gbrainx");
  expect(index).toContain("license: personal-use");
  for (const entry of entries) {
    expect(entry).toMatch(/^e2e-duplicate-charge-prevention\/[^/]+\.md$/);
    const content = execFileSync("unzip", ["-p", archive, entry], { encoding: "utf8" });
    const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    expect(frontmatter).not.toBeNull();
    expect(frontmatter![1]).toMatch(/^source:\s*gbrainx\s*$/m);
    expect(frontmatter![1]).toMatch(/^license:\s*personal-use\s*$/m);
    if (!entry.endsWith("/index.md")) {
      expect(index).toContain(`[[${entry.split("/").at(-1)!.slice(0, -3)}]]`);
    }
  }
  const downloadPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("e2e-duplicate-charge-prevention.zip");
  expect(await download.failure()).toBeNull();
  await expect(page.getByRole("status")).toHaveText("利用結果を保存しました。");
  await page.getByRole("tab", { name: "収益" }).click();
  const after = await earnings.textContent();
  expect(after).toMatch(/^作者収益 \$\d+\.\d{2}$/);
  expect(Number(after!.match(/\$(\d+\.\d{2})/)![1])).toBeCloseTo(Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45, 2);
  await expect(secondEarnings).toHaveText(after!);
  await page.reload();
  await page.getByRole("tab", { name: "収益" }).click();
  await expect(earnings).toHaveText(after!);
  await page.getByRole("tab", { name: "Claude Code" }).click();
  await page.getByLabel("検索", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "検索する" }).click();
  await expect(result.getByTestId("transaction-result").getByRole("button", { name: "解決", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("invalid stored data is backed up before recovery and remains available after a new publish", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gbrainx:v1", "invalid store"));
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("status")).toHaveText("以前の保存データを退避し、初期状態から始めました。");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1:backup:1"))).toBe("invalid store");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).packs)).toBeInstanceOf(Array);
  await preparePack(page);
  await page.getByRole("button", { name: "パックを作る" }).click();
  await page.getByRole("button", { name: "出品する" }).click();
  await expect(page.getByRole("status").and(page.locator(":not([data-testid])"))).toHaveText("パックを出品しました。");
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1:backup:1"))).toBe("invalid store");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gbrainx:v1")!).packs.some((p: { author: string }) => p.author === "you"))).toBe(true);
});
