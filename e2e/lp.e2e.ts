import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { lpDict, type Lang } from "./dict";

const seller = JSON.parse(readFileSync(new URL("../app/sell/i18n.json", import.meta.url), "utf8")) as typeof import("../app/sell/i18n.json");
const fontHosts = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

function trackForeignRequests(page: Page, baseURL: string | undefined): string[] {
  const foreign: string[] = [];
  const origin = new URL(baseURL ?? "http://localhost").origin;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== origin && !fontHosts.test(url.hostname)) foreign.push(request.url());
  });
  return foreign;
}

for (const audience of ["buyer", "seller"] as const) {
  for (const lang of ["ja", "en"] as Lang[]) {
    const t = audience === "buyer" ? lpDict(lang) : seller[lang];
    const path = `${audience === "buyer" ? "/" : "/sell"}${lang === "en" ? "?lang=en" : ""}`;
    const demoPath = lang === "en" ? "/demo?lang=en" : "/demo";
    const otherPath = audience === "buyer" ? (lang === "en" ? "/sell?lang=en" : "/sell") : (lang === "en" ? "/?lang=en" : "/");

    test.describe(`${audience} LP (${lang})`, () => {
      test("serves localized metadata and HTML language before hydration", async ({ request }) => {
        const response = await request.get(path);
        expect(response.ok()).toBeTruthy();
        const html = await response.text();
        expect(html).toMatch(new RegExp(`<html[^>]+lang="${lang}"`));
        expect(html).toContain(`<title>GbrainX | ${t.eyebrow}</title>`);
        expect(html).toContain(`name="description" content="${t.sub.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`);
      });

      test("shows the translated content and keeps Typeform dormant when unconfigured", async ({ page, baseURL }) => {
        const foreign = trackForeignRequests(page, baseURL);
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${t.h1a}${t.h1b}`);
        await expect(page.getByText(t.sub, { exact: true })).toBeVisible();
        await expect(page.locator("body")).not.toContainText(/装着|mount/i);
        if (audience === "buyer") await expect(page.getByRole("img", { name: "Claude Code loading an expert brain" })).toBeVisible();
        for (const text of [t.pT, t.sT, t.howTitle, t.safeTitle]) await expect(page.getByRole("heading", { name: text, exact: true })).toBeVisible();
        for (const text of [t.s1t, t.s2t, t.s3t, t.k1t, t.k2t, t.k3t]) await expect(page.getByText(text, { exact: true })).toBeVisible();
        await expect(page.getByRole("contentinfo").getByText(t.footer, { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: t.ctaForm, exact: true })).toHaveCount(0);
        await expect(page.getByText(t.formNote, { exact: true })).toHaveCount(0);
        await expect(page.locator(`a[href="${demoPath}"]`)).toHaveCount(2);
        await expect(page.locator(`a[href="${otherPath}"]`).first()).toBeVisible();
        expect(foreign, "initial page must not contact Typeform or other third parties").toEqual([]);
      });

      test("fits a 390px viewport and gives demo CTAs a usable tap target", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        expect(widths.scroll).toBeLessThanOrEqual(widths.client);
        const ctas = page.locator(`a[href="${demoPath}"]`);
        await expect(ctas).toHaveCount(2);
        for (let i = 0; i < 2; i++) {
          const box = await ctas.nth(i).boundingBox();
          expect(box).not.toBeNull();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.width).toBeGreaterThanOrEqual(44);
        }
        await ctas.first().click();
        await expect(page).toHaveURL(new RegExp(lang === "en" ? "/demo\\?lang=en$" : "/demo$"));
      });
    });
  }

  test(`${audience} language controls switch copy and links`, async ({ page }) => {
    const path = audience === "buyer" ? "/" : "/sell";
    await page.goto(path + "?utm_source=test-source&utm_medium=test-medium&utm_campaign=test-campaign");
    const en = audience === "buyer" ? lpDict("en") : seller.en;
    const ja = audience === "buyer" ? lpDict("ja") : seller.ja;
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`\\?utm_source=test-source&utm_medium=test-medium&utm_campaign=test-campaign&lang=en$`));
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("GbrainX | " + en.eyebrow);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", en.sub);
    await expect(page.getByText(en.sub, { exact: true })).toBeVisible();
    await expect(page.locator('a[href="/demo?lang=en"]').first()).toBeVisible();
    await page.getByRole("button", { name: "JA", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`\\?utm_source=test-source&utm_medium=test-medium&utm_campaign=test-campaign&lang=ja$`));
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page).toHaveTitle("GbrainX | " + ja.eyebrow);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", ja.sub);
    await expect(page.getByText(ja.sub, { exact: true })).toBeVisible();
    await expect(page.locator('a[href="/demo"]').first()).toBeVisible();
  });
}
