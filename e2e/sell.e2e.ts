import { expect, test } from "@playwright/test";

test("seller page links, language and optional form", async ({ page }) => {
  await page.goto("/sell?lang=ja");
  const repository = page.locator('.sell-about-links a[href="https://github.com/garrytan/gbrain"]');
  await expect(repository).toHaveText("garrytan/gbrain");
  await expect(page.locator(".sell-hero h1")).toHaveText("GBrain に残した経験を、誰かの AI に売る。");
  await expect(page.locator(".sell-hero").getByRole("button", { name: "動画を見る" })).toBeVisible();
  await expect(page.locator(".sell-hero").getByRole("link", { name: "デモを触る" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "出品まで 4ステップ" })).toBeVisible();
  if (process.env.EXPECT_SELL_CTA_UNSET === "1") {
    await expect(page.getByRole("button", { name: "出品する" })).toHaveCount(0);
    await expect(page.locator(".sell-form-note")).toHaveCount(0);
  }
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/lang=en/);
  await expect(page.locator(".sell-hero h1")).toHaveText("Let every agent work with your brain.Get paid like an expert.");
  await expect(page.locator(".sell-hero").getByRole("button", { name: "Watch video" })).toBeVisible();
  await expect(page.locator(".sell-hero").getByRole("link", { name: "Try the demo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Four steps to list" })).toBeVisible();
  await expect(page.locator('.sell-actions a[href="/demo?lang=en"]').first()).toBeVisible();
  if (process.env.EXPECT_SELL_CTA_UNSET === "1") {
    await expect(page.getByRole("button", { name: "Apply to list" })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "JA", exact: true }).click();
  await expect(page.getByRole("heading", { name: "出品まで 4ステップ" })).toBeVisible();
});

test("seller steps wrap and retain their SVG icons", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/sell");
  const cards = page.locator(".sell-steps article");
  await expect(cards).toHaveCount(4);
  await expect(page.locator(".sell-steps article svg")).toHaveCount(4);
  const positions = await cards.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  expect(positions[0]).toBe(positions[1]);
  expect(positions[1]).toBe(positions[2]);
  expect(positions[3]).toBeGreaterThan(positions[2]);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await cards.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  for (let i = 1; i < mobile.length; i++) expect(mobile[i]).toBeGreaterThan(mobile[i - 1]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

for (const lang of ["en", "ja"]) {
  test(`seller page fits a 390px viewport in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/sell?lang=${lang}`);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator(".sell-steps article")).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}
