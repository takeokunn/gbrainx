import { expect, test, type Page } from "@playwright/test";
import { demoDict, fixtures, fmt, type Lang } from "./dict";
import { collect, expectTimeline, progress, startRecording, stopRecording, type Check } from "./timeline";

const { pack, agent, memoryPages } = fixtures;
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

function agentChecks(): Check[] {
	const texts = (key: "mounting" | "running" | "solved") => (["ja", "en"] as Lang[]).map((l) => demoDict(l).status[key]);
	return [
		{ name: "mounting", selector: '[role="status"]', texts: texts("mounting") },
		{ name: "running", selector: '[role="status"]', texts: texts("running") },
		{ name: "solved", selector: '[role="status"]', texts: texts("solved") },
	];
}
// SPEC A-3: seconds after pressing buy.
const AGENT_EXPECTED = { mounting: 0, running: 900, solved: 2100 };

const chip = (page: Page, id: string) => page.locator("button").filter({ hasText: new RegExp(`^${id}$`) });

async function open(page: Page, lang: Lang = "ja") {
	await page.goto(lang === "en" ? "/demo?lang=en" : "/demo");
	await expect(page.getByRole("button", { name: demoDict(lang).upload })).toBeVisible();
	await expect(page).toHaveTitle(demoDict(lang).title);
	await expect(page.locator("[data-mode]")).toHaveAttribute("lang", lang);
	await expect(page.getByRole("group", { name: demoDict(lang).language })).toBeVisible();
}

async function upload(page: Page, lang: Lang = "ja") {
	await page.getByRole("button", { name: demoDict(lang).upload }).click();
	await expect(chip(page, KEPT_IDS[0])).toBeVisible();
}

async function toAgentViaPublish(page: Page, lang: Lang = "ja") {
	const t = demoDict(lang);
	await upload(page, lang);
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
		await expect(page.getByText("~/brain")).toBeVisible();
		for (let n = 1; n <= 4; n++) await expect(page.locator(`[data-gate="${n}"]`)).toHaveAttribute("data-status", "idle");
		await expect(page.locator('[data-pack="placeholder"]')).toContainText(t.packPlaceholder);
		await expect(page.getByRole("button", { name: t.compile })).toBeEnabled();
		expect(await progress(page, t.progressLabel)).toEqual({ current: 0, green: 0 });
		await expect(page.getByRole("button", { name: t.tabFactory })).toHaveAttribute("aria-pressed", "true");
	});

	test("upload shows 8 chips (3 kept / 5 pruned) and chips toggle the kept count", async ({ page }) => {
		await open(page);
		await upload(page);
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
		await expect(page.locator('[data-card="eval"]')).toContainText(pack.eval.with);
		for (const row of pack.scrubbed) await expect(page.locator('[data-card="scrub"]')).toContainText(row.after);
		for (const node of pack.nodes) await expect(page.locator('[data-card="graph"]')).toContainText(`[[${node}]]`);

		await expect(page.getByRole("button", { name: t.again })).toBeEnabled();
		await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 1, green: 1 });
	});

	test("kept count flows into the gate-1 stat", async ({ page }) => {
		await open(page);
		await upload(page);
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
		await expect(page.locator('[data-gate="1"]')).toHaveAttribute("data-status", "running");
	});
});

test.describe("live agent screen", () => {
	const t = demoDict("ja");
	const status = (page: Page) => page.getByRole("status");

	test("publish moves to the agent screen, which starts stuck", async ({ page }) => {
		await open(page);
		await toAgentViaPublish(page);
		await expect(page.getByRole("button", { name: t.tabAgent })).toHaveAttribute("aria-pressed", "true");
		await expect(status(page)).toHaveText(t.status.stuck);
		await expect(page.getByText(agent.budgetBefore, { exact: true })).toBeVisible();
		await expect(page.getByText(agent.royaltyBefore, { exact: true })).toBeVisible();
		await expect(page.getByText(agent.symptom)).toHaveCount(2);
		await expect(page.getByText(t.loop, { exact: true })).toBeVisible();
		await expect(page.getByText(t.notMounted, { exact: true })).toBeVisible();
		await expect(page.getByText(pack.confidence, { exact: true }).first()).toBeVisible();
		await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 2, green: 2 });
	});

	test("buy goes mounting, running, solved on the A-3 timetable and the numbers move", async ({ page }) => {
		await open(page);
		await page.getByRole("button", { name: t.tabAgent }).click();
		await expect(status(page)).toHaveText(t.status.stuck);
		await startRecording(page, agentChecks());
		await page.getByRole("button", { name: t.buy }).click();
		await expect(page.getByRole("button", { name: t.mounting })).toBeDisabled();

		const seen = await collect(page, ["mounting", "running", "solved"]);
		expectTimeline(seen, AGENT_EXPECTED);
		await stopRecording(page);

		await expect(status(page)).toHaveText(t.status.solved);
		await expect(page.getByText(agent.budgetBefore, { exact: true })).toHaveCSS("text-decoration-line", "line-through");
		await expect(page.getByText(`→ ${agent.budgetAfter}`, { exact: true })).toBeVisible();
		await expect(page.getByText(agent.royaltyAfter, { exact: true })).toBeVisible();
		await expect(page.getByText(agent.task, { exact: false })).toBeVisible();
		await expect(page.getByText(t.a3Done, { exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: t.swapped })).toBeVisible();
		await expect(page.getByText(t.live, { exact: true })).toBeVisible();
		for (const line of agent.diff) await expect(page.getByText(line.slice(2), { exact: false }).first()).toBeVisible();
		await expect(page.getByText(t.cite, { exact: true })).toBeVisible();
		// Past the last step every dot is done and none is wide.
		await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: -1, green: 4 });
	});

	test("intermediate phases show the mount line and retry row", async ({ page }) => {
		await open(page);
		await page.getByRole("button", { name: t.tabAgent }).click();
		await page.getByRole("button", { name: t.buy }).click();
		await expect(page.getByText(t.fetching)).toBeVisible();
		await expect(page.getByText(t.tokens)).toBeVisible({ timeout: 3_000 });
		await expect(page.getByText(t.a3Run, { exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: t.swapped })).toHaveCSS("background-color", "rgb(220, 232, 247)");
		await expect(page.getByText(t.a3Done, { exact: true })).toBeVisible({ timeout: 4_000 });
		await expect(page.getByRole("button", { name: t.swapped })).toHaveCSS("background-color", "rgb(227, 246, 236)");
	});

	test("reset this screen returns to stuck and can buy again", async ({ page }) => {
		await open(page);
		await page.getByRole("button", { name: t.tabAgent }).click();
		await page.getByRole("button", { name: t.buy }).click();
		await expect(status(page)).toHaveText(t.status.solved, { timeout: 6_000 });
		await page.getByRole("button", { name: t.resetAgent }).click();
		await expect(status(page)).toHaveText(t.status.stuck);
		await expect(page.getByText(agent.royaltyBefore, { exact: true })).toBeVisible();
		await expect(page.getByText(`→ ${agent.budgetAfter}`)).toHaveCount(0);
		await expect(page.getByRole("button", { name: t.buy })).toBeEnabled();
	});

	test("reset this screen mid-run stops the timers", async ({ page }) => {
		await open(page);
		await page.getByRole("button", { name: t.tabAgent }).click();
		await page.getByRole("button", { name: t.buy }).click();
		await expect(status(page)).toHaveText(t.status.running, { timeout: 3_000 });
		await page.getByRole("button", { name: t.resetAgent }).click();
		await page.waitForTimeout(2_800);
		await expect(status(page)).toHaveText(t.status.stuck);
	});
});

test.describe("language switch and restart", () => {
	test("JA/EN keeps a running factory timeline", async ({ page }) => {
		const en = demoDict("en");
		await open(page);
		await upload(page);
		await startRecording(page, FACTORY_CHECKS);
		await page.getByRole("button", { name: demoDict("ja").compile }).click();
		await expect(page.locator('[data-gate="2"]')).toHaveAttribute("data-status", "running", { timeout: 3_000 });

		await page.getByRole("button", { name: "EN", exact: true }).click();
		await expect(page.locator("html")).toHaveAttribute("lang", "en");
		await expect(page.locator("[data-mode]")).toHaveAttribute("lang", "en");
		await expect(page).toHaveTitle(en.title);
		await expect(page.getByRole("group", { name: en.language })).toBeVisible();
		await expect(page.getByRole("button", { name: en.verifying })).toBeDisabled();
		await expect(page.locator('[data-gate="2"]')).toContainText(en.gates[1]);
		await expect(page.locator('[data-gate="1"]')).toContainText(fmt(en.stats[0], { n: 3 }));

		const seen = await collect(page, FACTORY_CHECKS.map((c) => c.name));
		expectTimeline(seen, FACTORY_EXPECTED);
		await stopRecording(page);
		await expect(page.locator('[data-pack="verified"]')).toContainText(en.verifiedPack);
		await expect(page.getByRole("button", { name: en.publish })).toBeVisible();

		await page.getByRole("button", { name: "JA", exact: true }).click();
		await expect(page.locator('[data-pack="verified"]')).toContainText(demoDict("ja").verifiedPack);
	});

	test("JA/EN keeps a running agent timeline", async ({ page }) => {
		const ja = demoDict("ja");
		const en = demoDict("en");
		await open(page);
		await page.getByRole("button", { name: ja.tabAgent }).click();
		await startRecording(page, agentChecks());
		await page.getByRole("button", { name: ja.buy }).click();
		await expect(page.getByRole("status")).toHaveText(ja.status.running, { timeout: 3_000 });

		await page.getByRole("button", { name: "EN", exact: true }).click();
		await expect(page.getByRole("status")).toHaveText(en.status.running);
		await expect(page.getByText(en.a3Run, { exact: true })).toBeVisible();

		const seen = await collect(page, ["mounting", "running", "solved"]);
		expectTimeline(seen, AGENT_EXPECTED);
		await stopRecording(page);
		await expect(page.getByRole("status")).toHaveText(en.status.solved);
		await expect(page.getByText(`→ ${agent.budgetAfter}`)).toBeVisible();

		await page.getByRole("button", { name: "JA", exact: true }).click();
		await expect(page.getByRole("status")).toHaveText(ja.status.solved);
		await expect(page.getByText(agent.royaltyAfter, { exact: true })).toBeVisible();
	});

	test("restart mid-compile stops every timer and keeps the language", async ({ page }) => {
		const en = demoDict("en");
		await open(page, "en");
		await upload(page, "en");
		await page.getByRole("button", { name: en.compile }).click();
		await expect(page.locator('[data-gate="2"]')).toHaveAttribute("data-status", "running", { timeout: 3_000 });

		await page.getByRole("button", { name: en.restart }).click();
		await expect(page.getByRole("button", { name: en.upload })).toBeVisible();
		await expect(page.getByRole("button", { name: en.compile })).toBeEnabled();
		await expect(page.locator("html")).toHaveAttribute("lang", "en");

		// The original timeline would have reached the pack at 4.2s, i.e. ~3s from here.
		await page.waitForTimeout(3_500);
		for (let n = 1; n <= 4; n++) await expect(page.locator(`[data-gate="${n}"]`)).toHaveAttribute("data-status", "idle");
		await expect(page.locator('[data-pack="placeholder"]')).toBeVisible();
		expect(await progress(page, en.progressLabel)).toEqual({ current: 0, green: 0 });
	});

	test("restart mid-buy stops the agent timers and returns to the factory", async ({ page }) => {
		const t = demoDict("ja");
		await open(page);
		await toAgentViaPublish(page);
		await page.getByRole("button", { name: t.buy }).click();
		await expect(page.getByRole("status")).toHaveText(t.status.running, { timeout: 3_000 });

		await page.getByRole("button", { name: t.restart }).click();
		await expect(page.getByRole("button", { name: t.tabFactory })).toHaveAttribute("aria-pressed", "true");
		await expect(page.getByRole("button", { name: t.upload })).toBeVisible();

		await page.waitForTimeout(2_500);
		await page.getByRole("button", { name: t.tabAgent }).click();
		await expect(page.getByRole("status")).toHaveText(t.status.stuck);
		await expect(page.getByText(agent.royaltyBefore, { exact: true })).toBeVisible();
		await expect(page.getByRole("button", { name: t.buy })).toBeEnabled();
	});

	test("restart after a finished run returns everything to the initial state", async ({ page }) => {
		const t = demoDict("ja");
		await open(page);
		await toAgentViaPublish(page);
		await page.getByRole("button", { name: t.buy }).click();
		await expect(page.getByRole("status")).toHaveText(t.status.solved, { timeout: 6_000 });
		await page.getByRole("button", { name: t.restart }).click();
		await expect(page.getByRole("button", { name: t.upload })).toBeVisible();
		await expect.poll(() => progress(page, t.progressLabel)).toEqual({ current: 0, green: 0 });
	});
});
