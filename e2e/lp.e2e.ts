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
    const path = `${audience === "buyer" ? "/" : "/sell"}?lang=${lang}`;
    const otherPath = audience === "buyer" ? "/sell" : "/";

    test.describe(`${audience} LP (${lang})`, () => {
      test("serves localized metadata and HTML language before hydration", async ({ request }) => {
        const response = await request.get(path);
        expect(response.ok()).toBeTruthy();
        const html = await response.text();
        expect(html).toMatch(new RegExp(`<html[^>]+lang="${lang}"`));
        expect(html).toContain(`<title>GbrainX | ${t.eyebrow}</title>`);
        expect(html).toContain(`name="description" content="${t.sub.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`);
      });

      test("shows the translated content and keeps Typeform dormant on initial load", async ({ page, baseURL }) => {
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
        const formButtons = page.getByRole("button", { name: t.ctaForm, exact: true });
        const formNote = page.getByText(t.formNote, { exact: true });
        const formCount = await formButtons.count();
        if (audience === "seller" || formCount === 0) {
          expect(formCount).toBe(0);
          await expect(formNote).toHaveCount(0);
        } else {
          expect(formCount).toBe(3);
          for (const button of await formButtons.all()) await expect(button).toBeVisible();
          await expect(formNote).toBeVisible();
        }
        const demos = page.locator('a[href^="/demo"]');
        await expect(demos).toHaveCount(2);
        for (const href of await demos.evaluateAll(nodes => nodes.map(node => (node as HTMLAnchorElement).href))) {
          expect(new URL(href).searchParams.get("lang") ?? "en").toBe(lang);
        }
        const other = page.locator("a").filter({ hasText: t.navOther }).first();
        await expect(other).toBeVisible();
        const otherUrl = new URL((await other.getAttribute("href"))!, page.url());
        expect(otherUrl.pathname).toBe(otherPath);
        expect(otherUrl.searchParams.get("lang") ?? "en").toBe(lang);
        expect(foreign, "initial page must not contact Typeform or other third parties").toEqual([]);
      });

      test("fits a 390px viewport and gives demo CTAs a usable tap target", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        expect(widths.scroll).toBeLessThanOrEqual(widths.client);
        const ctas = page.locator('a[href^="/demo"]');
        await expect(ctas).toHaveCount(2);
        for (let i = 0; i < 2; i++) {
          const box = await ctas.nth(i).boundingBox();
          expect(box).not.toBeNull();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.width).toBeGreaterThanOrEqual(44);
        }
        await ctas.first().click();
        await expect(page).toHaveURL(/\/demo(?:\?.*)?$/);
        expect(new URL(page.url()).searchParams.get("lang") ?? "en").toBe(lang);
      });
    });
  }

  test(`${audience} language controls switch copy and links`, async ({ page }) => {
    const path = audience === "buyer" ? "/" : "/sell";
    await page.goto(path + "?lang=ja&utm_source=test-source&utm_medium=test-medium&utm_campaign=test-campaign");
    const en = audience === "buyer" ? lpDict("en") : seller.en;
    const ja = audience === "buyer" ? lpDict("ja") : seller.ja;
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("lang")).toBe("en");
    for (const [key, value] of Object.entries({ utm_source: "test-source", utm_medium: "test-medium", utm_campaign: "test-campaign" })) expect(new URL(page.url()).searchParams.get(key)).toBe(value);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("GbrainX | " + en.eyebrow);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", en.sub);
    await expect(page.getByText(en.sub, { exact: true })).toBeVisible();
    await expect(page.locator('a[href^="/demo"]').first()).toBeVisible();
    const enDemoUrl = new URL((await page.locator('a[href^="/demo"]').first().getAttribute("href"))!, page.url());
    expect(enDemoUrl.searchParams.get("lang") ?? "en").toBe("en");
    await page.getByRole("button", { name: "JA", exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("lang")).toBe("ja");
    for (const [key, value] of Object.entries({ utm_source: "test-source", utm_medium: "test-medium", utm_campaign: "test-campaign" })) expect(new URL(page.url()).searchParams.get(key)).toBe(value);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page).toHaveTitle("GbrainX | " + ja.eyebrow);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", ja.sub);
    await expect(page.getByText(ja.sub, { exact: true })).toBeVisible();
    const demoUrl = new URL((await page.locator('a[href^="/demo"]').first().getAttribute("href"))!, page.url());
    expect(demoUrl.searchParams.get("lang")).toBe("ja");
  });

  test(`${audience} defaults to English`, async ({ page }) => {
    await page.goto(audience === "buyer" ? "/" : "/sell");
    const en = audience === "buyer" ? lpDict("en") : seller.en;
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("GbrainX | " + en.eyebrow);
    await expect(page.getByText(en.sub, { exact: true })).toBeVisible();
  });
}
