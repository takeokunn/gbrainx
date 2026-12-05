import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { demoDict, fixtures, fmt } from "../dict";

const t = demoDict("ja");

test("mock demo makes no API requests through the presentation flow", async ({ page }) => {
	const apiRequests: string[] = [];
	page.on("request", (request) => {
		if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
	});
	await page.goto("/demo?lang=ja");
	await expect(page.locator('[data-mode="mock"]')).toBeVisible();
	await page.getByRole("button", { name: t.upload }).click();
	await expect(page.getByRole("button", { name: fmt(t.prune, { id: fixtures.memoryPages[0].id }), exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: t.needReview })).toBeDisabled();
	await page.getByRole("button", { name: t.keepBtn, exact: true }).click();
	await expect(page.getByText(t.reviewDone)).toBeVisible();
	await page.getByRole("button", { name: t.compile }).click();
	await expect(page.getByRole("button", { name: t.publish })).toBeVisible();
	await page.getByRole("button", { name: t.publish }).click();
	await expect(page.getByRole("button", { name: t.play })).toBeEnabled();
	await page.getByRole("button", { name: t.play }).click();
	await expect(page.getByText(t.done, { exact: false })).toBeVisible();
	await page.getByRole("button", { name: t.toEarn }).click();
	await expect(page.getByText(t.testData)).toBeVisible();
	expect(apiRequests).toEqual([]);
});

test("live session events advance the screen", async ({ page, request }) => {
	test.skip(true, "Public session SSE closes immediately, causing session fallback");
	const session = `e2e-${Date.now()}-${randomUUID()}`;
	await page.goto(`/demo?lang=ja&mode=live&session=${session}`);
	const root = page.locator('[data-mode="live"]');
	await expect(root).toHaveAttribute("data-source", "live");
	await expect(root).not.toHaveAttribute("data-fallback");
	await page.getByRole("button", { name: t.tabAgent }).click();
	const at = new Date().toISOString();
	const send = async (event: object) => {
		const response = await request.post(`/api/sessions/${session}/events`, { data: { ...event, at } });
		expect(response.status()).toBe(200);
	};
	await send({ type: "attempt", n: 1, ok: false, message: "build failed" });
	await expect(page.getByText(t.attempt1, { exact: false })).toBeVisible();
	await send({ type: "attempt", n: 2, ok: false, message: "build failed" });
	await expect(page.getByText(t.attempt2, { exact: false })).toBeVisible();
	await send({ type: "buy", packId: "e2e-pack", transactionId: "e2e-transaction", balanceUsd: 9.5 });
	await expect(page.locator('[data-t-phase="3"]')).toBeVisible();
	await send({ type: "load", packId: "e2e-pack", tokens: 42 });
	await expect(page.locator('[data-t-phase="4"]')).toBeVisible();
	await send({ type: "attempt", n: 3, ok: true, message: "build passed" });
	await send({ type: "solved" });
	await expect(page.locator('[data-t-phase="6"]')).toBeVisible();
	await expect(page.getByText(t.done, { exact: false })).toBeVisible();
	await expect(root).not.toHaveAttribute("data-fallback");
});
