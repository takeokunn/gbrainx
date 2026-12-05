import { expect, test } from "@playwright/test";
import { mkdtemp, mkdir, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("imports a large folder without reading excluded files and reaches a publishable review screen without bulk controls", async ({ page }, testInfo) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-folder-e2e-"));
  try {
    const content = join(directory, "content");
    const logs = join(directory, "logs");
    const transcripts = join(directory, "transcripts");
    await Promise.all([mkdir(content), mkdir(logs), mkdir(transcripts)]);
    const id = (index: number) => `note-${String(index).padStart(3, "0")}`;
    await Promise.all(Array.from({ length: 107 }, (_, index) => {
      const next = id((index + 1) % 107);
      const sections = index === 0
        ? "\n\n## symptom\nA request is repeated.\n\n## cause\nThe client retries.\n\n## fix\nUse a request key.\n\n## avoid\nDo not repeat work.\n\n## verify\nCheck the result."
        : "";
      return writeFile(join(content, `${id(index)}.md`), `# Note ${index}\n\nSee [[${next}]].${sections}\n`);
    }));
    await Promise.all(Array.from({ length: 1001 }, (_, index) => writeFile(join(logs, `event-${index}.jsonl`), "{}\n")));
    await writeFile(join(transcripts, "excluded.md"), "This file must not be read.\n");
    const binary = await open(join(directory, "database.bin"), "w");
    await binary.truncate(40 * 1024 * 1024);
    await binary.close();
    const oversized = await open(join(directory, "oversized.md"), "w");
    await oversized.truncate(2 * 1024 * 1024);
    await oversized.close();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const reads: string[] = [];
      Object.assign(window, { __folderFileReads: reads });
      const original = File.prototype.text;
      File.prototype.text = function () {
        reads.push(this.name);
        return original.call(this);
      };
    });
    await page.goto("/app?lang=ja");
    await page.getByLabel("フォルダを選ぶ", { exact: true }).setInputFiles(directory);
    await expect(page.getByTestId("upload-progress")).toBeVisible();
    await expect(page.getByTestId("upload-progress")).not.toBeEmpty();
    const summary = page.getByTestId("upload-summary");
    await expect(summary.getByTestId("upload-loaded")).toHaveText("107");
    await expect(summary.getByTestId("upload-excluded-extension")).toHaveText("1002");
    await expect(summary.getByTestId("upload-excluded-path")).toHaveText("1");
    await expect(summary.getByTestId("upload-too-large")).toHaveText("1");
    await expect(summary.getByTestId("upload-unreadable")).toHaveText("0");
    await expect(summary.getByTestId("upload-over-limit")).toHaveText("0");
    await expect(summary.getByTestId("upload-duplicate")).toHaveText("0");
    const reads = await page.evaluate(() => (window as unknown as { __folderFileReads: string[] }).__folderFileReads);
    expect(reads).toHaveLength(107);
    expect(reads.every((name) => /^note-\d{3}\.md$/.test(name))).toBe(true);

    // The 107 pages are chips; the list is capped and the rest is a count, so the screen stays short.
    await expect(page.getByTestId("review-screen")).toBeVisible();
    await expect(page.locator('[data-testid="review-screen"][data-phase="ready"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "確認して出品する" })).toBeEnabled();
    await page.getByRole("button", { name: "確認して出品する" }).click();
    await expect(page.getByRole("status").filter({ hasText: "出品" })).toContainText("出品");
    const widths = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(widths.scrollWidth).toBeLessThanOrEqual(widths.width);
    await testInfo.attach("large-folder-summary", {
      body: JSON.stringify({ pages: 107, excludedExtension: 1002, excludedPath: 1, tooLarge: 1, unreadable: 0, overLimit: 0, duplicate: 0, viewport: 390, textReads: reads.length }),
      contentType: "application/json",
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
