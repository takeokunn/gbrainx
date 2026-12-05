import { expect, test } from "@playwright/test";
import { mkdtemp, mkdir, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("imports a large folder without reading excluded files and keeps long lists usable", async ({ page }, testInfo) => {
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

    async function checkScrollable(label: string) {
      const region = page.getByRole("region", { name: label });
      await expect(region).toHaveAttribute("tabindex", "0");
      const dimensions = await region.evaluate((element) => ({ height: element.clientHeight, scrollHeight: element.scrollHeight }));
      expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.height);
      await region.focus();
      await region.press("End");
      await expect.poll(() => region.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    }

    await checkScrollable("分類結果");
    await page.getByRole("button", { name: "分類する" }).click();
    await checkScrollable("段落の判定");
    const pending = page.getByTestId("paragraph-review-pending");
    await expect(pending).toHaveCount(0);
    await page.getByRole("button", { name: "コンパイル＆検証" }).click();
    await expect(page.getByTestId("gate-prune")).toHaveAttribute("data-status", "passed");
    await expect(page.getByTestId("gate-distill")).toHaveAttribute("data-status", "passed");
    await page.getByLabel("検索語（改行区切り）").fill("repeat request\nrequest failure\nretry behavior");
    await page.getByTestId("evaluation-problem").fill("An example check fails on retry.");
    await page.getByLabel("テスト名（改行区切り）").fill("prevents duplicate work");
    await page.getByTestId("evaluation-keywords").fill("request key, client retries");
    await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
    await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");
    await page.getByLabel("パック名").fill("Synthetic request guide");
    await expect(page.getByTestId("gate-scrub")).toContainText(/出品物の伏せ字\s+\d+\s+件/);
    await page.getByRole("button", { name: "確認した" }).click();
    await expect(page.getByTestId("gate-scrub")).toHaveAttribute("data-status", "passed");
    await page.getByRole("button", { name: "パックを作る" }).click();
    await page.getByRole("button", { name: "出品する" }).click();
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
