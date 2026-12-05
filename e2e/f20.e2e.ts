import { expect, test } from "@playwright/test";

test("sample pack can be published, found, purchased, and earned from", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  const earnings = page.getByText(/^作者収益 \$/);
  const before = await earnings.textContent();
  expect(before).toMatch(/^作者収益 \$\d+\.\d{2}$/);

  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.getByText("8 ページ", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "分類する" }).click();
  await page.getByRole("button", { name: "秘密を除去する" }).click();
  await expect(page.getByText(/再スキャン 0 件/)).toBeVisible();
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
  await secondTab.goto("/app");
  await expect(secondTab.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  const secondEarnings = secondTab.getByText(/^作者収益 \$/);
  await expect(secondEarnings).toHaveText(before!);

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
  const after = await earnings.textContent();
  expect(after).toMatch(/^作者収益 \$\d+\.\d{2}$/);
  expect(Number(after!.match(/\$(\d+\.\d{2})/)![1])).toBeCloseTo(Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45, 2);
  await expect(secondEarnings).toHaveText(after!);
  await page.reload();
  await expect(earnings).toHaveText(after!);
});

test("invalid stored data is not overwritten", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gbrainx:v1", "invalid store"));
  await page.goto("/app");
  await expect(page.getByRole("status")).toHaveText("保存データを読み込めませんでした。保存は停止しています。");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeDisabled();
  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.getByText("8 ページ", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "分類する" }).click();
  await page.getByRole("button", { name: "秘密を除去する" }).click();
  await page.getByRole("button", { name: "パックを作る" }).click();
  await expect(page.getByRole("button", { name: "出品する" })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("gbrainx:v1"))).toBe("invalid store");
});
