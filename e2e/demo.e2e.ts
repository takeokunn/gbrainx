import { expect, test, type Page } from "@playwright/test";
import { createServer } from "vite";
import { demoDict as demoCopy, fixtures, fmt, type Lang } from "./dict";
import { collect, expectTimeline, progress, startRecording, stopRecording, type Check } from "./timeline";

const { pack, session, earningsSeed, memoryPages } = fixtures;
let accessibility: Record<Lang, { title: string; language: string }>;
test.beforeAll(async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
  try {
    const { getDict } = await server.ssrLoadModule("/app/demo/i18n.ts");
    accessibility = { ja: getDict("ja"), en: getDict("en") };
  } finally {
    await server.close();
  }
});
const demoDict = (lang: Lang) => ({
  ...demoCopy(lang),
  get title() { return accessibility[lang].title; },
  get language() { return accessibility[lang].language; },
});
const KEPT_IDS = memoryPages.filter((p) => p.expertise).map((p) => p.id);
const PRUNED_IDS = memoryPages.filter((p) => !p.expertise).map((p) => p.id);

const gateRunning = (n: number): Check => ({ name: `gate${n}`, selector: `[data-gate="${n}"][data-status="running"]` });
const FACTORY_CHECKS: Check[] = [
	gateRunning(1),
	gateRunning(2),
	gateRunning(3),
	gateRunning(4),
	{ name: "pack", selector: '[data-pack="verified"]' },
];
// SPEC A-3: seconds after pressing compile.
const FACTORY_EXPECTED = { gate1: 0, gate2: 1000, gate3: 2000, gate4: 3100, pack: 4200 };

const AGENT_CHECKS: Check[] = [1, 2, 3, 4, 5, 6].map((phase) => ({
  name: `phase${phase}`, selector: `[data-t-phase="${phase}"]`,
}));
const AGENT_EXPECTED = { phase1: 0, phase2: 800, phase3: 1600, phase4: 2400, phase5: 3300, phase6: 4300 };

const chip = (page: Page, id: string) => page.locator("button").filter({ hasText: new RegExp(`^${id}$`) });

async function open(page: Page, lang: Lang = "ja") {
	await page.goto(`/demo?lang=${lang}`);
	await expect(page.getByRole("button", { name: demoDict(lang).upload })).toBeVisible();
	await expect(page).toHaveTitle(demoDict(lang).title);
	await expect(page.locator("[data-mode]")).toHaveAttribute("lang", lang);
	await expect(page.getByRole("group", { name: demoDict(lang).language })).toBeVisible();
	await expect(page.locator('[data-mode] > header + [aria-live="polite"]')).toHaveCount(0);
}

async function upload(page: Page, lang: Lang = "ja") {
	await page.getByRole("button", { name: demoDict(lang).upload }).click();
	await expect(chip(page, KEPT_IDS[0])).toBeVisible();
}

async function review(page: Page, lang: Lang = "ja", choice: "keep" | "drop" = "keep") {
	const t = demoDict(lang);
	await expect(page.getByRole("button", { name: t.needReview })).toBeDisabled();
	await page.getByRole("button", { name: choice === "keep" ? t.keepBtn : t.dropBtn, exact: true }).click();
	await expect(page.getByText(t.reviewDone)).toBeVisible();
}

async function toAgentViaPublish(page: Page, lang: Lang = "ja") {
	const t = demoDict(lang);
	await upload(page, lang);
	await review(page, lang);
	await page.getByRole("button", { name: t.compile }).click();
	await expect(page.getByRole("button", { name: t.publish })).toBeVisible({ timeout: 8_000 });
	await page.getByRole("button", { name: t.publish }).click();
}

test.describe("factory screen", () => {
	const t = demoDict("ja");

	test("initial state", async ({ page }) => {
		await open(page);
		await expect(page.locator("html")).toHaveAttribute("lang", "ja");
		await expect(page.getByRole("heading", { name: t.memTitle })).toBeVisible();
		await expect(page.getByText("~/brain", { exact: true })).toBeVisible();
		for (let n = 1; n <= 4; n++) await expect(page.locator(`[data-gate="${n}"]`)).toHaveAttribute("data-status", "idle");
		await expect(page.locator('[data-pack="placeholder"]')).toContainText(t.packPlaceholder);
		await expect(page.getByRole("button", { name: t.compile })).toBeEnabled();
		expect(await progress(page, t.progressLabel)).toEqual({ current: 0, green: 0 });
		await expect(page.getByRole("button", { name: t.tabFactory })).toHaveAttribute("aria-pressed", "true");
	});

	test("upload shows 8 chips (3 kept / 5 pruned) and chips toggle the kept count", async ({ page }) => {
		await open(page);
		await upload(page);
		await expect(page.getByText(t.paraTitle)).toBeVisible();
		await expect(page.getByText(t.reviewPending)).toBeVisible();
		await expect(page.getByText(t.tagDropAuto)).toBeVisible();
		await expect(page.getByText(t.tagKeepAuto)).toBeVisible();
		for (const id of KEPT_IDS) await expect(chip(page, id)).toHaveAttribute("aria-pressed", "true");
		for (const id of PRUNED_IDS) await expect(chip(page, id)).toHaveAttribute("aria-pressed", "false");
		for (const id of KEPT_IDS) await expect(chip(page, id)).toHaveAttribute("aria-label", fmt(t.prune, { id }));
		for (const id of PRUNED_IDS) await expect(chip(page, id)).toHaveAttribute("aria-label", fmt(t.keepIt, { id }));
		await expect(page.getByText(fmt(t.kept, { n: 3 }), { exact: true })).toBeVisible();
		await expect(page.getByText(t.legendKeep, { exact: true })).toBeVisible();
		await expect(page.getByText(t.legendPrune, { exact: true })).toBeVisible();

		// A pruned chip becomes kept, a kept chip becomes pruned.
		await chip(page, PRUNED_IDS[0]).click();
		await expect(chip(page, PRUNED_IDS[0])).toHaveAttribute("aria-pressed", "true");
		await expect(chip(page, PRUNED_IDS[0])).toHaveAttribute("aria-label", fmt(t.prune, { id: PRUNED_IDS[0] }));
		await expect(page.getByText(fmt(t.kept, { n: 4 }), { exact: true })).toBeVisible();
		await chip(page, KEPT_IDS[0]).click();
		await expect(chip(page, KEPT_IDS[0])).toHaveAttribute("aria-pressed", "false");
		await expect(chip(page, KEPT_IDS[0])).toHaveAttribute("aria-label", fmt(t.keepIt, { id: KEPT_IDS[0] }));
		await expect(page.getByText(fmt(t.kept, { n: 3 }), { exact: true })).toBeVisible();
		await chip(page, PRUNED_IDS[0]).click();
		await chip(page, KEPT_IDS[0]).click();
		await expect(chip(page, PRUNED_IDS[0])).toHaveAttribute("aria-pressed", "false");
		await expect(chip(page, KEPT_IDS[0])).toHaveAttribute("aria-pressed", "true");
		await expect(page.getByText(fmt(t.kept, { n: 3 }), { exact: true })).toBeVisible();
	});

	test("compile runs the 4 gates on the A-3 timetable and offers the pack", async ({ page }) => {
		await open(page);
		await upload(page);
		await review(page);
		await startRecording(page, FACTORY_CHECKS);
		await page.getByRole("button", { name: t.compile }).click();

		// Mid-run: button locked, chips locked.
		await expect(page.getByRole("button", { name: t.verifying })).toBeDisabled();
		await expect(chip(page, KEPT_IDS[0])).toBeDisabled();

		const seen = await collect(page, FACTORY_CHECKS.map((c) => c.name));
		expectTimeline(seen, FACTORY_EXPECTED);
		await stopRecording(page);

		for (let i = 0; i < 4; i++) {
			await expect(page.locator(`[data-gate="${i + 1}"]`)).toHaveAttribute("data-status", "passed");
			await expect(page.locator(`[data-gate="${i + 1}"]`)).toContainText(fmt(t.stats[i], { n: 3 }));
		}
		const card = page.locator('[data-pack="verified"]');
		await expect(card).toContainText(t.verifiedPack);
		await expect(card).toContainText(pack.title);
		await expect(card).toContainText(t.packLift);
		await expect(card).toContainText(t.packScrub);
		await expect(card).toContainText(pack.price);
		await expect(card).toContainText(t.perMount);
		await expect(card.getByRole("button", { name: t.publish })).toBeVisible();

		for (const card of ["graph", "scrub", "eval"]) await expect(page.locator(`[data-card="${card}"]`)).toHaveCSS("opacity", "1");
		await expect(page.locator('[data-card="eval"]')).toContainText(t.evalMetaDone);
		for (const row of t.evalStages) await expect(page.locator('[data-card="eval"]')).toContainText(row[0]);
		for (const row of pack.scrubbed) {
			await expect(page.locator('[data-card="scrub"]')).toContainText(row.before);
			await expect(page.locator('[data-card="scrub"]')).toContainText(row.after);
		}
		for (const row of t.dist) await expect(page.locator('[data-card="graph"]')).toContainText(row[2]);
		for (const layer of t.scrubLayers) await expect(page.locator('[data-card="scrub"]')).toContainText(layer);
		await expect(page.locator('[data-card="scrub"]')).toContainText(t.denyTag);

		await expect(page.getByRole("button", { name: t.again })).toBeEnabled();
		await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 1, green: 1 });
	});

	test("kept count flows into the gate-1 stat", async ({ page }) => {
		await open(page);
		await upload(page);
		await review(page, "ja", "drop");
		await chip(page, PRUNED_IDS[0]).click();
		await page.getByRole("button", { name: t.compile }).click();
		await expect(page.locator('[data-gate="1"]')).toContainText(fmt(t.stats[0], { n: 4 }), { timeout: 8_000 });
		// "Run again" replays from the start.
		await expect(page.getByRole("button", { name: t.again })).toBeEnabled();
		await page.getByRole("button", { name: t.again }).click();
		await expect(page.locator('[data-gate="1"]')).toHaveAttribute("data-status", "running");
		await expect(page.locator('[data-pack="placeholder"]')).toBeVisible();
	});

	test("compile without upload uploads first", async ({ page }) => {
		await open(page);
		await page.getByRole("button", { name: t.compile }).click();
		await expect(chip(page, KEPT_IDS[0])).toBeVisible();
		await expect(page.locator('[data-gate="1"]')).toHaveAttribute("data-status", "idle");
		await expect(page.getByRole("button", { name: t.needReview })).toBeDisabled();
	});

	test("review choices gate compilation and reset clears the decision", async ({ page }) => {
		await open(page);
		await upload(page);
		await expect(page.getByText(t.reviewPending)).toBeVisible();
		await expect(page.getByRole("button", { name: t.needReview })).toBeDisabled();
		await review(page, "ja", "drop");
		await expect(page.getByText(t.tagDropOk)).toBeVisible();
		await expect(page.getByRole("button", { name: t.dropBtn, exact: true })).toHaveCount(0);
		await expect(page.getByRole("button", { name: t.keepBtn, exact: true })).toHaveCount(0);
		await expect(page.getByRole("button", { name: t.compile })).toBeEnabled();
		await page.getByRole("button", { name: t.restart }).click();
		await upload(page);
		await review(page, "ja", "keep");
		await expect(page.getByText(t.tagKeepOk)).toBeVisible();
	});
});

test("demo defaults to English", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: demoDict("en").upload })).toBeVisible();
  await expect(page).toHaveTitle(demoDict("en").title);
});

test("logo returns home while preserving language", async ({ page }) => {
  await open(page, "ja");
  await page.getByRole("link", { name: "GbrainX", exact: true }).click();
  await expect(page).toHaveURL(/\/\?lang=ja$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await open(page, "en");
  await page.getByRole("link", { name: "GbrainX", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).toString());
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test.describe("Claude Code and earnings", () => {
  const t = demoDict("ja");

  test("shows the full revenue split label on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.getByRole("button", { name: t.tabEarn }).click();
    const segment = page.getByText("10%", { exact: true });
    await expect(segment).toBeVisible();
    const bounds = await segment.evaluate((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return { text: text.getBoundingClientRect().toJSON(), bar: element.parentElement!.getBoundingClientRect().toJSON() };
    });
    expect(bounds.text.left).toBeGreaterThanOrEqual(bounds.bar.left);
    expect(bounds.text.right).toBeLessThanOrEqual(bounds.bar.right);
  });

  for (const lang of ["ja", "en"] as const) {
    test(`imports the resolved pack and clears it on replay and reset (${lang})`, async ({ page }) => {
      const dict = demoDict(lang);
      await open(page, lang);
      await page.getByRole("button", { name: dict.tabAgent }).click();
      await expect(page.getByRole("button", { name: dict.importBtn })).toHaveCount(0);
      await page.getByRole("button", { name: dict.play, exact: true }).click();
      await expect(page.getByText(dict.cacheLine)).toBeVisible({ timeout: 4000 });
      await expect(page.getByText(dict.mountedLine, { exact: false })).toBeVisible();
      await expect(page.getByRole("button", { name: dict.importBtn })).toBeVisible({ timeout: 6000 });
      const replay = page.getByRole("button", { name: dict.replay });
      const earn = page.getByRole("button", { name: dict.toEarn });
      const importButton = page.getByRole("button", { name: dict.importBtn });
      await expect(replay).toBeVisible();
      await expect(earn).toBeVisible();
      await expect(importButton).toBeVisible();
      expect(await replay.evaluate((node, earnText) => {
        const buttons = [...document.querySelectorAll("button")];
        return buttons.findIndex((button) => button.textContent?.includes(earnText)) > buttons.indexOf(node as HTMLButtonElement);
      }, dict.toEarn)).toBe(true);
      expect(await earn.evaluate((node, importText) => {
        const buttons = [...document.querySelectorAll("button")];
        return buttons.findIndex((button) => button.textContent?.includes(importText)) > buttons.indexOf(node as HTMLButtonElement);
      }, dict.importBtn)).toBe(true);
      await page.getByRole("button", { name: dict.importBtn }).click();
      await expect(page.getByRole("button", { name: dict.importDone })).toBeDisabled();
      await expect(page.getByText(`$ gbrainx import ${pack.slug} --to ~/brain`, { exact: false })).toBeVisible();
      await expect(page.getByText(dict.importLine, { exact: false })).toBeVisible();
      await expect(page.getByText(dict.importLine, { exact: false })).toContainText("~/brain/packs/");
      await expect(page.getByText(dict.importLine, { exact: false })).toContainText(lang === "ja" ? "3ページ" : "3 pages");
      await page.getByRole("button", { name: dict.toEarn }).click();
      await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
      await page.getByRole("button", { name: dict.tabAgent }).click();
      await expect(page.getByRole("button", { name: dict.importDone })).toBeDisabled();
      await page.getByRole("button", { name: dict.replay }).click();
      await expect(page.getByRole("button", { name: dict.importDone })).toHaveCount(0);
      await expect(page.getByText(dict.importLine, { exact: false })).toHaveCount(0);
      await expect(page.getByRole("button", { name: dict.importBtn })).toBeVisible({ timeout: 6000 });
      await page.getByRole("button", { name: dict.importBtn }).click();
      await page.getByRole("button", { name: dict.resetAgent }).click();
      await expect(page.getByRole("button", { name: dict.importDone })).toHaveCount(0);
      await expect(page.getByText(dict.importLine, { exact: false })).toHaveCount(0);
      await expect(page.getByRole("button", { name: dict.play, exact: true })).toBeEnabled();
    });
  }

  test("publish opens the session with its initial failures", async ({ page }) => {
    await open(page);
    await toAgentViaPublish(page);
    await expect(page.getByRole("button", { name: t.tabAgent })).toHaveAttribute("aria-pressed", "true");
    for (const text of [t.prompt, t.attempt1, t.attempt2, t.loop, t.none]) {
      await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByRole("button", { name: t.play })).toBeEnabled();
    await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 2, green: 2 });
  });

  test("the six-click presentation reaches earnings without mount terminology", async ({ page }) => {
    await open(page);
    await upload(page);
    await review(page);
    await page.getByRole("button", { name: t.compile }).click();
    await expect(page.getByRole("button", { name: t.publish })).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/装着|mount/i)).toHaveCount(0);
    await page.getByRole("button", { name: t.publish }).click();
    await expect(page.getByRole("button", { name: t.play })).toBeEnabled();
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.getByRole("button", { name: t.toEarn })).toBeVisible({ timeout: 6000 });
    await expect(page.getByText(/装着|mount/i)).toHaveCount(0);
    await page.getByRole("button", { name: t.toEarn }).click();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
    await expect(page.getByText(/装着|mount/i)).toHaveCount(0);
  });

  test("six-click presentation fits a 390px viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const languageButtons = page.getByRole("group", { name: t.language }).getByRole("button");
    await expect(languageButtons).toHaveText(["EN", "JA"]);
    const width = async () => page.evaluate(() => document.documentElement.scrollWidth);
    await expect.poll(width).toBeLessThanOrEqual(390);
    await upload(page);
    await review(page);
    await expect.poll(width).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: t.compile }).click();
    await expect(page.getByRole("button", { name: t.publish })).toBeVisible({ timeout: 8000 });
    await expect.poll(width).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: t.publish }).click();
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.getByRole("button", { name: t.toEarn })).toBeVisible({ timeout: 6000 });
    await expect.poll(width).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: t.toEarn }).click();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
    await expect.poll(width).toBeLessThanOrEqual(390);
    const table = page.locator("table");
    for (const label of [t.colPack, t.colMounts, t.colEarned]) await expect(table.getByRole("columnheader", { name: label, exact: true })).toBeVisible();
    for (const label of [t.colPrice, t.colSolved, t.colEval, t.colStatus]) await expect(table.locator("th").filter({ hasText: label })).toBeHidden();
    console.log(`390px scrollWidth: ${await width()}`);
  });

  test("session phases follow the timetable and update earnings once", async ({ page }) => {
    await open(page);
    await toAgentViaPublish(page);
    await page.getByRole("button", { name: t.tabEarn }).click();
    await expect(page.getByText(pack.title).first()).toBeVisible();
    await expect(page.getByText(t.testData)).toBeVisible();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.before);
    await expect(page.getByTestId("earn-uses")).toContainText(String(earningsSeed.uses30d.before));
    await expect(page.getByTestId("earn-solve-rate")).toContainText("91%");
    await expect(page.getByTestId("earn-30d")).toContainText(earningsSeed.earned30d.before);
    await page.getByRole("button", { name: t.tabAgent }).click();
    await startRecording(page, AGENT_CHECKS);
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.getByRole("button", { name: t.playing })).toBeDisabled();
    const seen = await collect(page, AGENT_CHECKS.map((c) => c.name));
    expectTimeline(seen, AGENT_EXPECTED);
    await stopRecording(page);
    for (const text of [t.think, t.evalPass, t.autoBuy, t.mountedLine, t.attempt3, t.done, t.cite]) {
      await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByText(`gbrainx.load("${pack.slug}")`, { exact: false })).toBeVisible();
    await expect(page.getByText(/装着|mount/i)).toHaveCount(0);
    for (const diff of session.diff) await expect(page.getByText(diff.line, { exact: false })).toBeVisible();
    await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 3, green: 3 });
    await page.getByRole("button", { name: t.toEarn }).click();
    await expect(page.getByText(t.testData)).toBeVisible();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
    await expect(page.getByTestId("earn-uses")).toContainText(String(earningsSeed.uses30d.after));
    await expect(page.getByTestId("earn-solve-rate")).toContainText("91%");
    await expect(page.getByTestId("earn-30d")).toContainText(earningsSeed.earned30d.after);
    await expect(page.getByText(t.justNow).first()).toBeVisible();
    await expect(page.getByText(pack.authorShare, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(t.packsTitle)).toBeVisible();
    await expect(page.getByText(t.activityTitle)).toBeVisible();
    await expect(page.getByText(t.pagesTitle)).toBeVisible();
    await expect(page.getByText(t.splitTitle)).toBeVisible();
    await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: -1, green: 4 });
    await page.getByRole("button", { name: t.tabAgent }).click();
    await page.getByRole("button", { name: t.replay }).click();
    await expect(page.getByText(t.done, { exact: false })).toBeVisible({ timeout: 6000 });
    await page.getByRole("button", { name: t.tabEarn }).click();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
  });

  test("purchase updates earnings before the session resolves", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: t.tabAgent }).click();
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.locator('[data-t-phase="3"]')).toBeVisible({ timeout: 3000 });
    await page.getByRole("button", { name: t.tabEarn }).click();
    await expect(page.getByTestId("earn-balance")).toContainText(earningsSeed.balance.after);
    await expect(page.getByTestId("earn-uses")).toContainText(String(earningsSeed.uses30d.after));
    await expect(page.getByTestId("earn-solve-rate")).toContainText("90%");
    await expect(page.getByTestId("earn-30d")).toContainText(earningsSeed.earned30d.after);
  });

  test("reset cancels a session and restores its initial state", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: t.tabAgent }).click();
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.locator('[data-t-phase="3"]')).toBeVisible({ timeout: 3000 });
    await page.getByRole("button", { name: t.resetAgent }).click();
    await page.waitForTimeout(3000);
    await expect(page.getByText(t.prompt, { exact: false })).toBeVisible();
    await expect(page.locator('[data-t-phase="6"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: t.play })).toBeEnabled();
  });
});

test.describe("language switch and restart", () => {
  test("language switches preserve paragraph review and imported state", async ({ page }) => {
    const ja = demoDict("ja");
    const en = demoDict("en");
    await open(page);
    await upload(page);
    await review(page, "ja", "drop");
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.getByText(en.tagDropOk)).toBeVisible();
    await expect(page.getByRole("button", { name: en.compile })).toBeEnabled();
    await page.getByRole("button", { name: "JA", exact: true }).click();
    await expect(page.getByText(ja.tagDropOk)).toBeVisible();
    await page.getByRole("button", { name: ja.tabAgent }).click();
    await page.getByRole("button", { name: ja.play }).click();
    await expect(page.getByRole("button", { name: ja.importBtn })).toBeVisible({ timeout: 6000 });
    await page.getByRole("button", { name: ja.importBtn }).click();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.getByRole("button", { name: en.importDone })).toBeDisabled();
    await expect(page.getByText(en.importLine, { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "JA", exact: true }).click();
    await expect(page.getByRole("button", { name: ja.importDone })).toBeDisabled();
    await expect(page.getByText(ja.importLine, { exact: false })).toBeVisible();
  });

  test("language switches while the factory timeline continues", async ({ page }) => {
    const ja = demoDict("ja");
    const en = demoDict("en");
    await open(page);
    await upload(page);
    await review(page);
    await startRecording(page, FACTORY_CHECKS);
    await page.getByRole("button", { name: ja.compile }).click();
    await expect(page.locator('[data-gate="2"]')).toHaveAttribute("data-status", "running", { timeout: 3000 });
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("[data-mode]")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle(en.title);
    await expect(page.getByRole("group", { name: en.language })).toBeVisible();
    await expect(page.getByRole("button", { name: en.verifying })).toBeDisabled();
    const seen = await collect(page, FACTORY_CHECKS.map((c) => c.name));
    expectTimeline(seen, FACTORY_EXPECTED);
    await stopRecording(page);
    await expect(page.getByRole("button", { name: en.publish })).toBeVisible();
  });

  test("language switches while the session timeline continues", async ({ page }) => {
    const ja = demoDict("ja");
    const en = demoDict("en");
    await open(page);
    await page.getByRole("button", { name: ja.tabAgent }).click();
    await startRecording(page, AGENT_CHECKS);
    await page.getByRole("button", { name: ja.play }).click();
    await expect(page.locator('[data-t-phase="2"]')).toBeVisible({ timeout: 3000 });
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.getByText(en.think, { exact: false })).toBeVisible();
    const seen = await collect(page, AGENT_CHECKS.map((c) => c.name));
    expectTimeline(seen, AGENT_EXPECTED);
    await stopRecording(page);
    await expect(page.getByText(en.done, { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "JA", exact: true }).click();
    await expect(page.getByText(ja.done, { exact: false })).toBeVisible();
  });

  test("restart cancels compilation and preserves language", async ({ page }) => {
    const en = demoDict("en");
    await open(page, "en");
    await upload(page, "en");
    await review(page, "en");
    await page.getByRole("button", { name: en.compile }).click();
    await expect(page.locator('[data-gate="2"]')).toHaveAttribute("data-status", "running", { timeout: 3000 });
    await page.getByRole("button", { name: en.restart }).click();
    await page.waitForTimeout(3500);
    await expect(page.getByRole("button", { name: en.upload })).toBeVisible();
    await expect(page.locator("[data-mode]")).toHaveAttribute("lang", "en");
    for (let n = 1; n <= 4; n++) await expect(page.locator(`[data-gate="${n}"]`)).toHaveAttribute("data-status", "idle");
    await expect(page.locator('[data-pack="placeholder"]')).toBeVisible();
    expect(await progress(page, en.progressLabel)).toEqual({ current: 0, green: 0 });
  });

  test("restart cancels the session and resets after completion", async ({ page }) => {
    const t = demoDict("ja");
    await open(page);
    await toAgentViaPublish(page);
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.locator('[data-t-phase="3"]')).toBeVisible({ timeout: 3000 });
    await page.getByRole("button", { name: t.restart }).click();
    await page.waitForTimeout(3000);
    await expect(page.getByRole("button", { name: t.upload })).toBeVisible();
    await page.getByRole("button", { name: t.tabAgent }).click();
    await expect(page.locator('[data-t-phase="6"]')).toHaveCount(0);
    await page.getByRole("button", { name: t.play }).click();
    await expect(page.getByText(t.done, { exact: false })).toBeVisible({ timeout: 6000 });
    await page.getByRole("button", { name: t.restart }).click();
    await expect(page.getByRole("button", { name: t.upload })).toBeVisible();
    await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 0, green: 0 });
  });
});
