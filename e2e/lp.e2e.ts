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
        expect(html).toContain(`<title>GbrainX | ${t.h1a} ${t.h1b}</title>`);
        expect(html).toContain(`name="description" content="${t.pD.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`);
      });

      test("shows the translated content and keeps Typeform dormant on initial load", async ({ page, baseURL }) => {
        const foreign = trackForeignRequests(page, baseURL);
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${t.h1a}${t.h1b}`);

        const hero = page.locator(audience === "buyer" ? ".buyer-hero" : ".sell-hero");
        await expect(hero.locator('a[href="https://github.com/garrytan/gbrain"]')).toHaveCount(0);
        await expect(page.locator("body")).not.toContainText(/装着|mount/i);
        if (audience === "buyer") await expect(page.getByRole("img", { name: "Claude Code loading an expert brain" })).toBeVisible();
        for (const text of [t.pT, t.sT, t.howTitle, t.safeTitle]) await expect(page.getByRole("heading", { name: text, exact: true })).toBeVisible();
        for (const text of [t.s1t, t.s2t, t.s3t, t.k1t, t.k2t, t.k3t]) await expect(page.getByText(text, { exact: true })).toBeVisible();
        await expect(page.getByRole("contentinfo").getByText(t.footer, { exact: true })).toBeVisible();
        const formButtons = page.getByRole("button", { name: t.ctaForm, exact: true });
        const formNote = page.getByText(t.formNote, { exact: true });
        const formCount = await formButtons.count();
        if (audience === "buyer" && process.env.E2E_EXPECT_BUYER_FORM === "present") expect(formCount).toBe(3);
        if (audience === "buyer" && process.env.E2E_EXPECT_BUYER_FORM === "absent") expect(formCount).toBe(0);
        if (audience === "seller") expect(formCount).toBe(3);
        if (formCount === 0) {
          expect(formCount).toBe(0);
          await expect(formNote).toHaveCount(0);
        } else {
          expect(formCount).toBe(3);
          for (const button of await formButtons.all()) await expect(button).toBeVisible();
          await expect(formNote).toHaveCount(0);
        }
        const demos = page.locator('a[href^="/demo"]');
        await expect(page.locator("header nav")).toHaveCount(0);
        const github = page.locator("header a[aria-label='GitHub']");
        await expect(github).toHaveAttribute("href", "https://github.com/takeokunn/gbrainx");
        await expect(github).toHaveAttribute("target", "_blank");
        await expect(github).toHaveAttribute("rel", "noopener noreferrer");
        await expect(github.locator("svg")).toBeVisible();
        await expect(hero.locator("a[aria-label='GitHub']")).toHaveCount(0);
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
    for (const [lang, copy] of [["en", en], ["ja", ja]] as const) {
      await page.getByRole("button", { name: lang.toUpperCase(), exact: true }).click();
      await expect.poll(() => new URL(page.url()).searchParams.get("lang")).toBe(lang);
      for (const [key, value] of Object.entries({ utm_source: "test-source", utm_medium: "test-medium", utm_campaign: "test-campaign" })) expect(new URL(page.url()).searchParams.get(key)).toBe(value);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page).toHaveTitle("GbrainX | " + copy.h1a + " " + copy.h1b);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", copy.pD);

      const demo = page.locator('a[href^="/demo"]').first();
      await expect(demo).toBeVisible();
      const demoUrl = new URL((await demo.getAttribute("href"))!, page.url());
      expect(demoUrl.searchParams.get("lang") ?? "en").toBe(lang);
    }
  });

  test(`${audience} defaults to English`, async ({ page }) => {
    await page.goto(audience === "buyer" ? "/" : "/sell");
    const en = audience === "buyer" ? lpDict("en") : seller.en;
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("GbrainX | " + en.h1a + " " + en.h1b);

  });
}

const brainCopy = {
  ja: [
    ["Ken", "元アクセラレーター パートナー", "最初の 10人のユーザーをどう集める？"],
    ["Aiko", "決済エンジニア", "リトライで二重課金するのはなぜ？"],
    ["Daniel", "データベース運用", "ロックせずにカラムを足すには？"],
    ["Yui", "iOS リリース", "審査リジェクトをどう直す？"],
    ["Leo", "セキュリティ・規制対応", "SOC 2 で最初に揃える証跡は？"],
  ],
  en: [
    ["Ken", "Former accelerator partner", "How do I find my first 10 users?"],
    ["Aiko", "Payments engineer", "Why does a retry charge twice?"],
    ["Daniel", "Database reliability", "Add a column without locking?"],
    ["Yui", "iOS releases", "How to fix an App Review rejection?"],
    ["Leo", "Security & compliance", "First evidence to gather for SOC 2?"],
  ],
} as const;

for (const lang of ["ja", "en"] as const) {
  test(`buyer expert brains have five localized cards in three desktop columns (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/?lang=${lang}`);
    const section = page.locator("#brains");
    await expect(section).toBeVisible();
    const cards = section.locator(".buyer-brain");
    await expect(cards).toHaveCount(5);
    for (const [index, expected] of brainCopy[lang].entries()) {
      for (const text of expected) await expect(cards.nth(index)).toContainText(text);
      const avatar = cards.nth(index).locator("img");
      await expect(avatar).toHaveAttribute("alt", "");
      await expect(avatar).toHaveAttribute("width", "48");
      await expect(avatar).toHaveAttribute("height", "48");
      await expect(avatar).toHaveAttribute("src", new RegExp(`/${expected[0].toLowerCase()}\\.svg$`));
      await expect.poll(() => avatar.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      const response = await page.request.get((await avatar.getAttribute("src"))!);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/svg+xml");
    }
    const boxes = await cards.evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect();
      return { top: r.top, left: r.left };
    }));
    expect(boxes[0].top).toBe(boxes[1].top);
    expect(boxes[1].top).toBe(boxes[2].top);
    expect(boxes[0].left).toBeLessThan(boxes[1].left);
    expect(boxes[1].left).toBeLessThan(boxes[2].left);
    expect(boxes[3].top).toBeGreaterThan(boxes[0].top);
  });
}

test("buyer mobile has no header navigation and scrolls the brain cards horizontally", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?lang=en");
  await expect(page.locator(".buyer-header nav")).toHaveCount(0);
  for (const arrow of await page.locator(".buyer-arrow").all()) await expect(arrow).toBeHidden();
  const headerForm = page.locator(".buyer-head > .buyer-form");
  if (await headerForm.count()) await expect(headerForm).toBeVisible();
  const languageButtons = await page.locator(".buyer-lang button").allTextContents();
  expect(languageButtons).toEqual(["EN", "JA"]);
  const command = page.locator(".buyer-command");
  await expect(command).toHaveText("$ claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp");
  const commandGeometry = await command.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = el.getBoundingClientRect();
    return { left: box.left, right: box.right, client: el.clientWidth, scroll: el.scrollWidth, lines: range.getClientRects().length };
  });
  expect(commandGeometry.left).toBeGreaterThanOrEqual(0);
  expect(commandGeometry.right).toBeLessThanOrEqual(390);
  expect(commandGeometry.scroll).toBeLessThanOrEqual(commandGeometry.client);
  expect(commandGeometry.lines).toBeGreaterThan(1);
  const grid = page.locator("#brains .buyer-brains-grid");
  const dimensions = await grid.evaluate(el => ({ client: el.clientWidth, scroll: el.scrollWidth }));
  expect(dimensions.scroll).toBeGreaterThan(dimensions.client);
  await grid.scrollIntoViewIfNeeded();
  const box = await grid.boundingBox();
  expect(box).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const y = box!.y + box!.height / 2;
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box!.x + box!.width - 30, y }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box!.x + 30, y }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => grid.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

for (const audience of ["buyer", "seller"] as const) {
  for (const lang of ["en", "ja"] as const) {
    test(`${audience} ${lang} video opens and closes three ways`, async ({ page }) => {
      await page.route("https://www.youtube-nocookie.com/**", route => route.fulfill({ status: 200, body: "" }));
      await page.goto(`${audience === "buyer" ? "/" : "/sell"}?lang=${lang}`);
      const t = audience === "buyer" ? lpDict(lang) : seller[lang];
      const buttons = page.getByRole("button", { name: t.ctaVideo, exact: true });
      await expect(buttons).toHaveCount(2);
      const dialog = page.getByRole("dialog", { name: t.ctaVideo });
      await buttons.first().click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(dialog.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/2td9Tri2ARw\?autoplay=1&rel=0&playsinline=1/);
      const nextLang = lang === "en" ? "ja" : "en";
      const nextCopy = audience === "buyer" ? lpDict(nextLang) : seller[nextLang];
      await page.getByRole("button", { name: nextLang.toUpperCase(), exact: true }).evaluate((button: HTMLButtonElement) => button.click());
      const translatedDialog = page.getByRole("dialog", { name: nextCopy.ctaVideo });
      await expect(translatedDialog).toBeVisible();
      await translatedDialog.getByRole("button", { name: "Close" }).click();
      await expect(translatedDialog).toHaveCount(0);
      await page.getByRole("button", { name: lang.toUpperCase(), exact: true }).click();
      await buttons.last().click();
      await expect(dialog).toBeVisible();
      await page.locator("[data-demo-video-backdrop]").click({ position: { x: 5, y: 5 } });
      await expect(dialog).toHaveCount(0);
      await buttons.first().click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });
  }
}
