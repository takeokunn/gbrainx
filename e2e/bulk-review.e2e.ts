import { expect, test } from "@playwright/test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const UNDECIDED = 60;

// Each ctx page is linked only from a personal page, so its paragraph is yellow (undecided).
async function importSynthetic(page: import("@playwright/test").Page, directory: string) {
  await writeFile(join(directory, "guide.md"), "Use an idempotency key for retries.\n");
  await Promise.all(Array.from({ length: UNDECIDED }, async (_, i) => {
    await writeFile(join(directory, `standup-${i}.md`), `Standup ${i}. See [[ctx-${i}]].\n`);
    await writeFile(join(directory, `ctx-${i}.md`), `Retry note ${i}.\n`);
  }));
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(directory);
  await expect(page.getByRole("status").first()).toHaveText(`Loaded ${1 + UNDECIDED * 2} pages.`);
  await page.getByRole("button", { name: "Classify" }).click();
}

test("keep all remaining, undo, and keyboard review work on 50+ undecided paragraphs", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-bulk-"));
  try {
    await importSynthetic(page, directory);
    const counts = page.getByTestId("review-counts");
    const decided = (await page.getByTestId("review-counts").textContent())!.match(/Drop (\d+)/)![1];
    await expect(counts).toHaveText(`Undecided ${UNDECIDED} · Keep 1 · Drop ${decided}`);
    // Above 20 undecided the one-by-one list is folded and the bulk action is the first control.
    await expect(page.getByTestId("review-each")).not.toHaveAttribute("open", "");
    await expect(page.getByText("all 4 gates still run")).toBeVisible();
    await expect(page.getByRole("button", { name: "Compile & verify" })).toBeDisabled();

    await page.getByRole("button", { name: "Keep all remaining" }).click();
    await expect(counts).toHaveText(`Undecided 0 · Keep ${1 + UNDECIDED} · Drop ${decided}`);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(counts).toHaveText(`Undecided ${UNDECIDED} · Keep 1 · Drop ${decided}`);
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);

    // Keyboard: K keeps and D drops the current undecided paragraph, then the next one becomes current.
    await page.getByTestId("review-each").locator("summary").click();
    await page.getByRole("region", { name: "Paragraph review" }).focus();
    await page.keyboard.press("k");
    await page.keyboard.press("d");
    await expect(counts).toHaveText(`Undecided ${UNDECIDED - 2} · Keep 2 · Drop ${Number(decided) + 1}`);
    await expect(page.locator('[data-current="true"]')).toHaveCount(1);

    await page.getByRole("button", { name: "Keep all remaining" }).click();
    await expect(counts).toContainText("Undecided 0");
    await page.getByRole("button", { name: "Compile & verify" }).click();
    await expect(page.getByTestId("distill-symptom")).toBeVisible();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the factory view fits the window at 1440px and the review list stays inside its card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("button", { name: "Try with the sample GBrain" }).click();
  await page.getByRole("button", { name: "Classify" }).click();
  await expect(page.getByTestId("review-counts")).toBeVisible();
  const fit = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, client: document.documentElement.clientHeight }));
  expect(fit.scroll).toBeLessThanOrEqual(fit.client);
  // No list region may extend past the bottom of the card that owns it.
  const overflow = await page.getByTestId("gate-prune").evaluate((card) => {
    card.scrollTop = card.scrollHeight;
    const cardBox = card.getBoundingClientRect();
    return [...card.querySelectorAll('[role="region"]')].filter((region) => region.getBoundingClientRect().height > 0)
      .map((region) => region.getBoundingClientRect().bottom - cardBox.bottom).filter((delta) => delta > 1);
  });
  expect(overflow).toEqual([]);
  await expect(page.getByRole("button", { name: "Compile & verify" })).toBeInViewport();
});
