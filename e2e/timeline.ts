import { expect, type Page } from "@playwright/test";

// Tolerance for network and scheduler jitter around the SPEC A-3 timetables.
export const TOLERANCE_MS = 600;

export interface Check {
	name: string;
	selector: string;
	// When set, the element's text must equal one of these (any language).
	texts?: string[];
}

interface Recorder {
	t0: number | null;
	seen: Record<string, number>;
}

declare global {
	interface Window {
		__rec?: Recorder;
	}
}

/**
 * Installs an in-page recorder: t0 is the first click after this call, and each check
 * is stamped with the first animation frame in which it holds. Measuring inside the
 * page keeps CDP round-trip latency out of the numbers.
 */
export async function startRecording(page: Page, checks: Check[]): Promise<void> {
	await page.evaluate((list) => {
		const rec: Recorder = { t0: null, seen: {} };
		window.__rec = rec;
		document.addEventListener(
			"click",
			() => {
				if (rec.t0 === null) rec.t0 = performance.now();
			},
			{ capture: true, once: true },
		);
		const tick = () => {
			if (rec.t0 !== null) {
				for (const check of list) {
					if (check.name in rec.seen) continue;
					const hit = [...document.querySelectorAll(check.selector)].some(
						(el) => !check.texts || check.texts.includes((el.textContent ?? "").trim()),
					);
					if (hit) rec.seen[check.name] = performance.now() - rec.t0;
				}
			}
			if (!window.__rec || window.__rec !== rec) return;
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}, checks);
}

/** Waits until every named check has been stamped and returns the stamps in ms. */
export async function collect(page: Page, names: string[], timeout = 12_000): Promise<Record<string, number>> {
	await expect
		.poll(async () => page.evaluate(() => Object.keys(window.__rec?.seen ?? {})), { timeout })
		.toEqual(expect.arrayContaining(names));
	return page.evaluate(() => ({ ...(window.__rec?.seen ?? {}) }));
}

export function expectTimeline(seen: Record<string, number>, expected: Record<string, number>): void {
	for (const [name, ms] of Object.entries(expected)) {
		expect(seen[name], `${name} at ~${ms}ms (seen ${Math.round(seen[name] ?? -1)}ms)`).toBeGreaterThanOrEqual(ms - TOLERANCE_MS);
		expect(seen[name], `${name} at ~${ms}ms (seen ${Math.round(seen[name] ?? -1)}ms)`).toBeLessThanOrEqual(ms + TOLERANCE_MS);
	}
}

export async function stopRecording(page: Page): Promise<void> {
	await page.evaluate(() => {
		delete window.__rec;
	});
}

/** Index of the wide (current-stage) progress dot, and how many dots are done (green). */
export async function progress(page: Page, label: string): Promise<{ current: number; green: number }> {
	return page.getByLabel(label, { exact: true }).evaluate((bar) => {
		const dots = [...bar.children] as HTMLElement[];
		return {
			current: dots.findIndex((dot) => dot.getBoundingClientRect().width > 12),
			green: dots.filter((dot) => getComputedStyle(dot).backgroundColor === "rgb(110, 231, 183)").length,
		};
	});
}
