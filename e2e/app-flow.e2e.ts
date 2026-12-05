import { expect, test } from "@playwright/test";

test("sample flows through review, compilation, sale, purchase and earnings", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  const earnings = page.getByTestId("earnings-balance");

  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.getByRole("status")).toHaveText("8 ページを読み込みました。");
  await page.getByRole("button", { name: "分類する" }).click();

  const pending = page.getByTestId("paragraph-review-pending");
  await expect(pending.first()).toBeVisible();
  const compile = page.getByRole("button", { name: /コンパイル/ });
  await expect(compile).toBeDisabled();
  const pendingCount = await pending.count();
  for (let remaining = pendingCount; remaining > 0; remaining--) {
    await pending.first().getByRole("button", { name: "外す" }).click();
    await expect(pending).toHaveCount(remaining - 1);
  }
  await expect(compile).toBeEnabled();
  await compile.click();

  await expect(page.getByTestId("gate-prune")).toHaveAttribute("data-status", "passed");
  const distill = page.getByTestId("gate-distill");
  await expect(distill).toBeVisible();
  for (const [field, text] of [
    ["symptom", "Retrying an order causes a duplicate charge."],
    ["cause", "A retry is treated as a separate request."],
    ["fix", "Use orderKey(order) for idempotency."],
    ["avoid", "Check event.id before processing a webhook."],
    ["verify", "Two requests for one order produce one charge."],
  ]) {
    const input = distill.getByTestId(`distill-${field}`);
    if (await input.isVisible() && !(await input.inputValue())) await input.fill(text);
  }
  await expect(page.getByTestId("gate-scrub")).toContainText(/再スキャン\s*0\s*件/);
  await page.getByRole("button", { name: "確認した" }).click();
  await expect(page.getByTestId("gate-evaluation")).toBeVisible();
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByTestId("evaluation-keywords").fill("orderKey, event.id");
  await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");

  await page.getByLabel("パック名").fill("E2E Duplicate Charge Prevention");
  await page.getByLabel("エラー文の例").fill("duplicate charge");
  const before = await earnings.textContent();
  expect(before).toMatch(/\$\d+\.\d{2}/);
  await page.getByRole("button", { name: /出品/ }).click();
  await page.getByLabel("検索", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "検索する" }).click();
  const result = page.getByRole("listitem").filter({ hasText: "E2E Duplicate Charge Prevention" });
  await expect(result).toBeVisible();
  await result.getByRole("button", { name: "購入する" }).click();
  const downloadPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("e2e-duplicate-charge-prevention.zip");
  expect(await download.failure()).toBeNull();
  const expected = (Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45).toFixed(2);
  await expect(earnings).toContainText(`$${expected}`);
});
