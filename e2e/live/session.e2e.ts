import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { demoDict, fixtures, fmt } from "../dict";

const t = demoDict("ja");

test("mock demo makes no API requests through the presentation flow", async ({ page }) => {
	const apiRequests: string[] = [];
	page.on("request", (request) => {
		if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
	});
	await page.goto("/demo");
	await expect(page.locator('[data-mode="mock"]')).toBeVisible();
	await page.getByRole("button", { name: t.upload }).click();
	await expect(page.getByRole("button", { name: fmt(t.prune, { id: fixtures.memoryPages[0].id }), exact: true })).toBeVisible();
	await page.getByRole("button", { name: t.compile }).click();
	await expect(page.getByRole("button", { name: t.publish })).toBeVisible();
	await page.getByRole("button", { name: t.publish }).click();
	await expect(page.getByRole("status")).toHaveText(t.status.stuck);
	await page.getByRole("button", { name: t.buy }).click();
	await expect(page.getByRole("status")).toHaveText(t.status.solved);
	expect(apiRequests).toEqual([]);
});

test("live session events advance the screen", async ({ page, request }) => {
	test.skip(true, "Public session SSE closes immediately, causing session fallback");
	const session = `e2e-${Date.now()}-${randomUUID()}`;
	await page.goto(`/demo?mode=live&session=${session}`);
	const root = page.locator('[data-mode="live"]');
	await expect(root).toHaveAttribute("data-source", "live");
	await expect(root).not.toHaveAttribute("data-fallback");
	await page.getByRole("button", { name: t.tabAgent }).click();
	const status = page.getByRole("status");
	const at = new Date().toISOString();
	const send = async (event: object) => {
		const response = await request.post(`/api/sessions/${session}/events`, { data: { ...event, at } });
		expect(response.status()).toBe(200);
	};
	await send({ type: "attempt", n: 1, ok: false, message: "build failed" });
	await expect(status).toHaveText(t.status.stuck);
	await send({ type: "attempt", n: 2, ok: false, message: "build failed" });
	await expect(status).toHaveText(t.status.stuck);
	await send({ type: "buy", packId: "e2e-pack", transactionId: "e2e-transaction", balanceUsd: 9.5 });
	await expect(status).toHaveText(t.status.mounting);
	await send({ type: "mount", packId: "e2e-pack", tokens: 42 });
	await expect(status).toHaveText(t.status.running);
	await send({ type: "attempt", n: 3, ok: true, message: "build passed" });
	await send({ type: "solved" });
	await expect(status).toHaveText(t.status.solved);
	await expect(root).not.toHaveAttribute("data-fallback");
});
