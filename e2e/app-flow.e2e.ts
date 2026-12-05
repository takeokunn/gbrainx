import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("a page without a symptom heading offers a cited candidate for author review", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-d31-"));
  try {
    await writeFile(join(directory, "payments.md"), "# Payments\nA charge is repeated on retry.\n");
    await page.goto("/app?lang=ja");
    await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
    await page.getByLabel("フォルダを選ぶ", { exact: true }).setInputFiles(directory);
    await expect(page.getByRole("status").filter({ hasText: "1 ページを読み込みました。" })).toBeVisible();
    await page.getByRole("button", { name: "分類する" }).click();
    await page.getByRole("button", { name: "コンパイル＆検証" }).click();

    const candidates = page.getByTestId("distill-fallback-candidates");
    await expect(candidates).toContainText("A charge is repeated on retry.");
    await expect(candidates).toContainText("payments#1");
    await expect(candidates).toContainText(/(?:0\.5|50%)/);
    const symptom = page.getByTestId("distill-symptom");
    await expect(symptom).toHaveValue("");
    await candidates.getByRole("button", { name: "症状に使う" }).first().click();
    await expect(symptom).toHaveValue("A charge is repeated on retry.");
    const cause = page.getByTestId("distill-cause");
    await expect(cause).toHaveValue("");
    const causeCandidates = page.getByTestId("distill-fallback-cause");
    await expect(causeCandidates).toContainText("payments#1");
    // Only the symptom suggestions start open; the other fields fold theirs away.
    await expect(candidates).toHaveJSProperty("open", true);
    await expect(causeCandidates).toHaveJSProperty("open", false);
    await causeCandidates.locator("summary").click();
    await causeCandidates.getByRole("button", { name: "原因に使う" }).first().click();
    await expect(cause).toHaveValue("A charge is repeated on retry.");
    for (const field of ["fix", "avoid", "verify"]) {
      await expect(page.getByTestId(`distill-fallback-${field}`)).toContainText("payments#1");
      await expect(page.getByTestId(`distill-${field}`)).toHaveValue("");
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

for (const lang of ["ja", "en"] as const) test(`only isolated pages are removed (${lang})`, async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-connected-"));
  try {
    await writeFile(join(directory, "alpha.md"), "# Alpha\n\nA retry may cause a duplicate charge. See [[beta]].\n");
    await writeFile(join(directory, "beta.md"), "# Beta\n\nUse an idempotency key for the retry. See [[alpha]].\n");
    await writeFile(join(directory, "gamma.md"), "# Gamma\n\nA separate issue has no related pages.\n");
    await writeFile(join(directory, "delta.md"), "# Delta\n\nAn independent solution links [[epsilon]].\n");
    await writeFile(join(directory, "epsilon.md"), "# Epsilon\n\nRelated advice links [[delta]].\n");
    await page.goto(`/app?lang=${lang}`);
    await expect(page.getByRole("button", { name: lang === "ja" ? "初期状態に戻す" : "Reset to initial state" })).toBeEnabled();
    await page.getByLabel(lang === "ja" ? "フォルダを選ぶ" : "Choose a folder", { exact: true }).setInputFiles(directory);
    await expect(page.getByRole("status").filter({ hasText: lang === "ja" ? "5 ページを読み込みました。" : "Loaded 5 pages." })).toBeVisible();
    await page.getByRole("button", { name: lang === "ja" ? "分類する" : "Classify" }).click();
    const pending = page.getByTestId("paragraph-review-pending");
    const count = await pending.count();
    for (let remaining = count; remaining > 0; remaining--) {
      await pending.first().getByRole("button", { name: lang === "ja" ? "残す" : "Keep" }).click();
      await expect(pending).toHaveCount(remaining - 1);
    }
    await page.getByRole("button", { name: lang === "ja" ? "コンパイル＆検証" : "Compile & verify" }).click();
    await expect(page.getByTestId("orphan-count")).toContainText(lang === "ja" ? "孤立したページ: 1 件" : "Isolated pages: 1");
    await expect(page.getByTestId("create-pack-blockers")).toContainText(lang === "ja" ? "テスト名かテストコードを入力してください。" : "Enter a test name or test code.");
    await page.getByLabel(lang === "ja" ? "テスト名（改行区切り）" : "Test names (one per line)").fill("checks retry safety");
    // The isolated page keeps the pack disconnected until it is removed.
    await expect(page.getByTestId("evaluation-issue-connected")).toHaveCount(1);
    await expect(page.getByTestId("gate-distill")).toHaveAttribute("data-status", "pending");
    await page.getByTestId("select-connected-pages").click();
    await expect(page.getByTestId("paragraph-gamma#1").getByRole("button", { name: lang === "ja" ? "外す" : "Drop" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("paragraph-delta#1").getByRole("button", { name: lang === "ja" ? "残す" : "Keep" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("paragraph-epsilon#1").getByRole("button", { name: lang === "ja" ? "残す" : "Keep" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("removed-isolated-pages")).toContainText(lang === "ja" ? "孤立したページを 1 件外しました" : "Removed 1 isolated page");
    await expect(page.getByTestId("isolated-pages")).toHaveCount(0);
    await expect(page.getByTestId("evaluation-issue-connected")).toHaveCount(0);
    await expect(page.getByTestId("gate-distill")).toHaveAttribute("data-status", "passed");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("sample flows through review, compilation, sale, purchase and earnings", async ({ page }) => {
  await page.goto("/app?lang=ja");
  await expect(page.getByRole("button", { name: "初期状態に戻す" })).toBeEnabled();
  await page.getByRole("tab", { name: "収益" }).click();
  const earnings = page.getByTestId("earnings-balance");
  const before = await earnings.textContent();
  expect(before).toMatch(/\$\d+\.\d{2}/);
  await page.getByRole("tab", { name: "ファクトリー" }).click();

  await page.getByRole("button", { name: "サンプルの GBrain で試す" }).click();
  await expect(page.getByRole("status")).toHaveText("8 ページを読み込みました。");
  await page.getByRole("button", { name: "分類する" }).click();

  const pending = page.getByTestId("paragraph-review-pending");
  await expect(pending.first()).toBeVisible();
  const compile = page.getByRole("button", { name: /コンパイル/ });
  await expect(compile).toBeDisabled();
  const pendingCount = await pending.count();
  for (let remaining = pendingCount; remaining > 0; remaining--) {
    await pending.first().getByRole("button", { name: "外す" }).click();
    await expect(pending).toHaveCount(remaining - 1);
  }
  for (const id of ["acme-checkout#1", "acme-checkout#2", "aws-prod-account#1"]) {
    await page.getByTestId(`paragraph-${id}`).getByRole("button", { name: "外す" }).click();
  }
  await expect(compile).toBeEnabled();
  await compile.click();

  await expect(page.getByTestId("gate-prune")).toHaveAttribute("data-status", "passed");
  const distill = page.getByTestId("gate-distill");
  await expect(distill).toBeVisible();
  for (const [field, text] of [
    ["symptom", "Retrying an order causes a duplicate charge."],
    ["cause", "A retry is treated as a separate request."],
    ["fix", "Use orderKey(order) for idempotency."],
    ["avoid", "Check event.id before processing a webhook."],
    ["verify", "Two requests for one order produce one charge."],
  ]) {
    const input = distill.getByTestId(`distill-${field}`);
    await input.fill(text);
  }
  await page.getByLabel("検索語（改行区切り）").fill("duplicate charge\ndouble charge\nrepeated payment");
  await expect(page.getByTestId("gate-evaluation")).toBeVisible();
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByLabel("テスト名（改行区切り）").fill("prevents duplicate order charges");
  await page.getByTestId("evaluation-keywords").fill("orderKey, event.id");
  await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");
  await page.getByLabel("パック名").fill("E2E Duplicate Charge Prevention");
  await page.getByLabel("エラー文の例").fill("duplicate charge");
  await expect(page.getByTestId("gate-scrub")).toContainText(/出品物の伏せ字\s+\d+\s+件/);
  await page.getByRole("button", { name: "確認した" }).click();
  await page.getByRole("button", { name: "パックを作る" }).click();
  await page.getByRole("button", { name: /出品/ }).click();
  await page.getByRole("tab", { name: "Claude Code" }).click();
  await page.getByLabel("検索", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "検索する" }).click();
  const result = page.getByRole("listitem").filter({ hasText: "E2E Duplicate Charge Prevention" });
  await expect(result).toBeVisible();
  await result.getByRole("button", { name: "購入する" }).click();
  const downloadPromise = page.waitForEvent("download");
  await result.getByRole("button", { name: "スキルを書き出す" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("e2e-duplicate-charge-prevention.zip");
  expect(await download.failure()).toBeNull();
  const archive = await download.path();
  const skillPath = ".claude/skills/e2e-duplicate-charge-prevention/SKILL.md";
  const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" }).trim().split("\n");
  expect(entries).toEqual([skillPath]);
  const skill = execFileSync("unzip", ["-p", archive, skillPath], { encoding: "utf8" });
  const parts = skill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/);
  expect(parts).not.toBeNull();
  expect(parts![1]).toContain('name: "e2e-duplicate-charge-prevention"');
  expect(parts![1]).toContain('description: "payments の専門知識。duplicate charge、double charge のときに使う。"');
  expect(parts![2]).toContain("Import `orderKey` from `./pay-client.mjs`");
  expect(parts![2]).toContain("orderKey(order)");
  const expected = (Number(before!.match(/\$(\d+\.\d{2})/)![1]) + 0.45).toFixed(2);
  await page.getByRole("tab", { name: "収益" }).click();
  await expect(earnings).toContainText(`$${expected}`);
});

test("default search terms are short keyword phrases that find the pack and allow the purchase", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("button", { name: "Try with the sample GBrain" }).click();
  await page.getByRole("button", { name: "Classify" }).click();
  const pending = page.getByTestId("paragraph-review-pending");
  for (let remaining = await pending.count(); remaining > 0; remaining--) {
    await pending.first().getByRole("button", { name: "Drop" }).click();
  }
  for (const id of ["acme-checkout#1", "acme-checkout#2", "aws-prod-account#1"]) {
    await page.getByTestId(`paragraph-${id}`).getByRole("button", { name: "Drop" }).click();
  }
  await page.getByRole("button", { name: "Compile & verify" }).click();

  const terms = page.getByLabel("Search terms (one per line)");
  const lines = (await terms.inputValue()).split("\n");
  expect(lines.length).toBeGreaterThanOrEqual(3);
  expect(lines.length).toBeLessThanOrEqual(5);
  for (const line of lines) {
    expect(line.split(/\s+/).length).toBeLessThanOrEqual(4);
    expect(line).not.toMatch(/[\d\\/]/);
  }

  const distill = page.getByTestId("gate-distill");
  for (const [field, text] of [
    ["symptom", "Retrying an order causes a duplicate charge."],
    ["cause", "A retry is treated as a separate request."],
    ["fix", "Use orderKey(order) for idempotency."],
    ["avoid", "Check event.id before processing a webhook."],
    ["verify", "Two requests for one order produce one charge."],
  ]) await distill.getByTestId(`distill-${field}`).fill(text);
  await expect(terms).toHaveValue(lines.join("\n"));
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByLabel("Test names (one per line)").fill("prevents duplicate order charges");
  await page.getByTestId("evaluation-keywords").fill("orderKey, event.id");
  await expect(page.getByTestId("evaluation-stage-0")).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("evaluation-stage-1")).toHaveAttribute("data-status", "passed");
  await page.getByLabel("Pack name").fill("Default Terms Pack");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByRole("button", { name: "Create pack" }).click();
  await page.getByRole("button", { name: /Publish/ }).click();
  await page.getByRole("tab", { name: "Claude Code" }).click();
  await page.getByLabel("Search", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("listitem").filter({ hasText: "Default Terms Pack" });
  await expect(result).toHaveCount(1);
  await result.getByRole("button", { name: "Buy" }).click();
  await expect(result.getByRole("button", { name: /Export skill/ })).toBeVisible();
  await page.screenshot({ path: process.env.E2E_SHOT_DIR ? `${process.env.E2E_SHOT_DIR}/default-terms-purchase.png` : undefined });
});

test("a disabled Create pack names the inputs that are still missing", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("button", { name: "Try with the sample GBrain" }).click();
  await page.getByRole("button", { name: "Classify" }).click();
  const pending = page.getByTestId("paragraph-review-pending");
  for (let remaining = await pending.count(); remaining > 0; remaining--) {
    await pending.first().getByRole("button", { name: "Drop" }).click();
  }
  for (const id of ["acme-checkout#1", "acme-checkout#2", "aws-prod-account#1"]) {
    await page.getByTestId(`paragraph-${id}`).getByRole("button", { name: "Drop" }).click();
  }
  await page.getByRole("button", { name: "Compile & verify" }).click();
  const blockers = page.getByTestId("create-pack-blockers");
  const create = page.getByRole("button", { name: "Create pack" });
  await expect(create).toBeDisabled();
  await expect(blockers).toContainText("Enter the problem in the Effect check card.");
  await expect(blockers).toContainText("Press Confirm in the redaction review.");
  await expect(page.getByTestId("confirm-blocker")).toHaveText("Complete the pack inputs and checks first.");

  for (const [field, text] of [
    ["symptom", "Retrying an order causes a duplicate charge."],
    ["cause", "A retry is treated as a separate request."],
    ["fix", "Use orderKey(order) for idempotency."],
    ["avoid", "Check event.id before processing a webhook."],
    ["verify", "Two requests for one order produce one charge."],
  ]) await page.getByTestId(`distill-${field}`).fill(text);
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByLabel("Test names (one per line)").fill("prevents duplicate order charges");
  await page.getByTestId("evaluation-keywords").fill("orderKey, nokeywordhere");
  await expect(blockers).toContainText("Keywords not in the pack text yet: nokeywordhere");
  await expect(blockers).not.toContainText("orderKey,");
  await page.getByTestId("evaluation-keywords").fill("orderKey, event.id");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(create).toBeEnabled();
  await expect(blockers).toHaveCount(0);
});

test("Keep all remaining reaches a purchase without hand-dropping any paragraph", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("button", { name: "Try with the sample GBrain" }).click();
  await page.getByRole("button", { name: "Classify" }).click();
  // The screen says up front that secret, customer and purchased paragraphs are not kept by Keep.
  await expect(page.getByText("never kept, even by Keep")).toBeVisible();
  await expect(page.getByRole("button", { name: "Compile & verify" })).toBeDisabled();
  await expect(page.getByTestId("compile-blocker")).toContainText("still undecided");
  await page.getByRole("button", { name: "Keep all remaining" }).click();
  await expect(page.getByTestId("compile-blocker")).toHaveCount(0);
  // The paragraph holding a demo key is flagged by the classifier, so Keep leaves it dropped.
  await expect(page.getByTestId("paragraph-acme-checkout#3").getByRole("button", { name: "Drop" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Compile & verify" }).click();

  // Pages that link to nothing keep the Distill gate closed; the blocker names them and the feedback below offers the fix.
  const blockers = page.getByTestId("create-pack-blockers");
  await expect(blockers).toContainText("not linked to any other page");
  await page.getByTestId("select-connected-pages").click();
  await expect(page.getByTestId("removed-isolated-pages")).toBeVisible();
  await expect(blockers).not.toContainText("not linked to any other page");

  // The five fields start empty; the blocker names them and one button fills them from the kept paragraphs.
  await expect(blockers).toContainText("Fill the empty fields in the Distill card: Symptom, Cause, Fix, Avoid, Verify");
  await page.getByTestId("use-all-suggestions").click();
  await expect(blockers).not.toContainText("Fill the empty fields");
  await page.getByTestId("evaluation-problem").fill("Expected a single charge after an order retry.");
  await page.getByLabel("Test names (one per line)").fill("prevents duplicate order charges");
  await page.getByTestId("evaluation-keywords").fill("order.merchantId, order.revision");
  await page.getByLabel("Pack name").fill("Keep All Pack");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByRole("button", { name: "Create pack" }).click();
  await page.getByRole("button", { name: /Publish/ }).click();
  await page.getByRole("tab", { name: "Claude Code" }).click();
  await page.getByLabel("Search", { exact: true }).fill("duplicate charge");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("listitem").filter({ hasText: "Keep All Pack" });
  await expect(result).toHaveCount(1);
  await result.getByRole("button", { name: "Buy" }).click();
  await expect(result.getByRole("button", { name: /Export skill/ })).toBeVisible();
});

test("the load confirmation is announced without pushing the panel down", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  const top = () => page.locator("#panel-factory").evaluate((panel) => Math.round(panel.getBoundingClientRect().top));
  const before = await top();
  await page.getByRole("button", { name: "Try with the sample GBrain" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loaded 8 pages." })).toHaveCount(1);
  expect(await top()).toBe(before);
});

test("after loading, the sample button is a compact tag, the drop area is gone and a folder can still be chosen", async ({ page }) => {
  const directory = await mkdtemp(join(tmpdir(), "gbrainx-reselect-"));
  try {
    await writeFile(join(directory, "payments.md"), "# Payments\nA charge is repeated on retry.\n");
    await page.goto("/app?lang=en");
    await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
    const sample = page.getByRole("button", { name: "Try with the sample GBrain" });
    expect((await sample.boundingBox())!.height).toBeGreaterThan(40);
    await sample.click();
    await expect(page.getByRole("status").filter({ hasText: "Loaded 8 pages." })).toHaveCount(1);
    expect((await sample.boundingBox())!.height).toBe(36);
    await expect(page.locator(".app-drop")).toHaveCount(0);
    await page.getByLabel("Choose a folder", { exact: true }).setInputFiles(directory);
    await expect(page.getByRole("status").filter({ hasText: "Loaded 1 pages." })).toHaveCount(1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the Earnings heading is an h1 at the same position as the demo, without the demo-data badge", async ({ page }) => {
  await page.goto("/app?lang=en");
  await expect(page.getByRole("button", { name: "Reset to initial state" })).toBeEnabled();
  await page.getByRole("tab", { name: /Earnings/ }).click();
  const heading = page.getByRole("heading", { level: 1, name: "Earnings" });
  await expect(heading).toBeVisible();
  expect(Math.round((await heading.boundingBox())!.y)).toBe(100);
  await expect(page.getByText("Last 30 days")).toBeVisible();
  await expect(page.getByText("Demo test data")).toHaveCount(0);
});
