import { expect, test, type Page } from "@playwright/test";

async function preparePack(page: Page) {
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
  await expect(page.getByTestId("gate-scrub")).toContainText(/再スキャン\s*0\s*件/);
  await page.getByRole("button", { name: "確認した" }).click();
}

test("sample pack can be published, found, purchased, and earned from", async ({ page }) => {
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  await page.getByRole("tab", { name: "収益" }).click();
  const earnings = page.getByText(/^作者収益 \$/);
  const before = await earnings.textContent();
  expect(before).toMatch(/^作者収益 \$\d+\.\d{2}$/);
  await page.getByRole("tab", { name: "ファクトリー" }).click();

  await preparePack(page);
  await page.getByLabel("パック名").fill("E2E Duplicate Charge Prevention");
  await page.getByLabel("エラー文の例").fill("duplicate charge");
  await page.getByRole("button", { name: "パックを作る" }).click();
  await page.getByRole("button", { name: "出品する" }).click();
  await expect(page.getByRole("status")).toHaveText("パックを出品しました。");

  const published = await page.evaluate(() => localStorage.getItem("gbrainx:v1"));
  await page.getByRole("button", { name: "出品する" }).click();
  await expect(page.getByRole("status")).toHaveText("同じ ID のパックが既にあります。別のパック名を指定してください。");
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
  const downloadPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("e2e-duplicate-charge-prevention.zip");
  expect(await download.failure()).toBeNull();
  await expect(page.getByRole("status")).toHaveText("E2E Duplicate Charge Prevention を購入しました。");
  await page.getByRole("tab", { name: "収益" }).click();
  const after = await earnings.textContent();
  expect(after).toMatch(/^作者収益 \$\d+\.\d{2}$/);
  expect(Number(after!.match(/\$(\d+\.\d{2})/)![1])).toBeCloseTo(Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45, 2);
  await expect(secondEarnings).toHaveText(after!);
  await page.reload();
  await page.getByRole("tab", { name: "収益" }).click();
  await expect(earnings).toHaveText(after!);
});

test("invalid stored data is not overwritten", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gbrainx:v1", "invalid store"));
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("status")).toHaveText("保存データを読み込めませんでした。保存は停止しています。");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeDisabled();
  await preparePack(page);
  await page.getByRole("button", { name: "パックを作る" }).click();
  await expect(page.getByRole("button", { name: "出品する" })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1"))).toBe("invalid store");
});
