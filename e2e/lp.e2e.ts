import { expect, test, type Page } from "@playwright/test";
import { lpDict, type Lang } from "./dict";

const FONT_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

function trackForeignRequests(page: Page, baseURL: string | undefined): string[] {
	const foreign: string[] = [];
	const origin = new URL(baseURL ?? "http://localhost").origin;
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.protocol.startsWith("http") && url.origin !== origin && !FONT_HOSTS.test(url.hostname)) {
			foreign.push(request.url());
		}
	});
	return foreign;
}

for (const lang of ["ja", "en"] as Lang[]) {
	test.describe(`LP (${lang})`, () => {
		const t = lpDict(lang);
		const path = lang === "en" ? "/?lang=en" : "/";

		test("has the 8 sections with dictionary copy", async ({ page, baseURL }) => {
			const foreign = trackForeignRequests(page, baseURL);
			await page.goto(path);
			await expect(page.locator("html")).toHaveAttribute("lang", lang);

			// 1 header: logo, nav links, language switch, CTA
			const header = page.getByRole("banner");
			await expect(header.getByText("GbrainX")).toBeVisible();
			await expect(header.getByRole("link", { name: t.navHow })).toHaveAttribute("href", "#how");
			await expect(header.getByRole("link", { name: t.navSafety })).toHaveAttribute("href", "#safety");
			await expect(header.getByRole("button", { name: "JA", exact: true })).toBeVisible();
			await expect(header.getByRole("button", { name: "EN", exact: true })).toBeVisible();
			await expect(header.getByRole("link", { name: t.ctaDemo })).toBeVisible();

			// 2 hero
			const hero = page.locator("#top");
			await expect(hero.getByText(t.eyebrow, { exact: true })).toBeVisible();
			await expect(hero.getByRole("heading", { level: 1 })).toContainText(t.h1a);
			await expect(hero.getByRole("heading", { level: 1 })).toContainText(t.h1b);
			await expect(hero.getByText(t.sub, { exact: true })).toBeVisible();
			await expect(hero.getByRole("link", { name: t.ctaDemo })).toBeVisible();
			await expect(hero.getByRole("link", { name: t.ctaSell })).toBeVisible();
			await expect(hero.getByText("claude mcp add gbrainx -- npx -y gbrainx-mcp")).toBeVisible();

			// 3 product still
			const product = page.getByRole("region", { name: t.fMounted });
			await expect(product.getByText(t.frameCaption, { exact: true })).toBeVisible();
			await expect(product.getByText("98%", { exact: true })).toBeVisible();
			await expect(product.getByText(t.fA3)).toBeVisible();

			// 4 problem
			const problem = page.getByRole("region", { name: t.pLabel });
			for (const text of [t.p1, t.p2, t.p3]) await expect(problem.getByText(text, { exact: true })).toBeVisible();

			// 5 how
			const how = page.locator("#how");
			await expect(how.getByRole("heading", { name: t.howTitle })).toBeVisible();
			for (const title of [t.s1t, t.s2t, t.s3t]) await expect(how.getByRole("heading", { name: title })).toBeVisible();

			// 6 numbers
			const numbers = page.getByRole("region", { name: t.n1 });
			for (const value of ["0 → 3/3", "1.2s", "$0.50", "90%"]) await expect(numbers.getByText(value, { exact: true })).toBeVisible();
			await expect(numbers.getByText(t.nNote, { exact: true })).toBeVisible();

			// 7 safety
			const safety = page.locator("#safety");
			await expect(safety.getByRole("heading", { name: t.safeTitle })).toBeVisible();
			await expect(safety.getByRole("heading", { name: t.safe1t })).toBeVisible();
			await expect(safety.getByRole("heading", { name: t.safe2t })).toBeVisible();

			// 8 closing and footer
			await expect(page.getByRole("heading", { name: t.endTitle })).toBeVisible();
			await expect(page.getByRole("contentinfo").getByText(t.footer, { exact: true })).toBeVisible();

			await expect(page.locator("main > section")).toHaveCount(7);
			expect(foreign, "requests to non-font third-party origins").toEqual([]);
		});

		test("every CTA carries the selected language to the demo", async ({ page }) => {
			await page.goto(path);
			const demoPath = lang === "en" ? "/demo?lang=en" : "/demo";
			const ctas = page.locator(`a[href="${demoPath}"]`);
			// header, hero (2), closing
			await expect(ctas).toHaveCount(4);
			for (let i = 0; i < 4; i++) {
				await page.goto(path);
				await ctas.nth(i).click();
				await expect(page).toHaveURL(new RegExp(lang === "en" ? "/demo\\?lang=en$" : "/demo$"));
				await expect(page.locator("html")).toHaveAttribute("lang", lang);
				await expect(page.getByRole("button", { name: lang.toUpperCase(), exact: true })).toHaveAttribute("aria-pressed", "true");
			}
		});

		test("no horizontal scroll at 390px", async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto(path);
			await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
			// The in-page nav is hidden on phones (SPEC A-5).
			await expect(page.getByRole("navigation", { name: t.navLabel })).toBeHidden();
		});
	});
}

test("language switch on the LP swaps copy and html lang", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1 })).toContainText(lpDict("ja").h1a);
	await page.getByRole("button", { name: "EN", exact: true }).click();
	await expect(page.getByRole("heading", { level: 1 })).toContainText(lpDict("en").h1a);
	await expect(page.locator("html")).toHaveAttribute("lang", "en");
	await expect(page.getByRole("banner").getByRole("link", { name: lpDict("en").ctaDemo })).toHaveAttribute("href", "/demo?lang=en");
	await page.getByRole("button", { name: "JA", exact: true }).click();
	await expect(page.locator("html")).toHaveAttribute("lang", "ja");
	await expect(page.getByRole("banner").getByRole("link", { name: lpDict("ja").ctaDemo })).toHaveAttribute("href", "/demo");
});
