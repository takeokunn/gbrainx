import { expect, it } from 'vitest';
import { classifyParagraphs, createPack, distill, distilledMarkdown, evaluateStatic, parse, passesPruning, rescan, scrub } from '../src';

it('creates a bounded pack from a large brain with missing fields and an isolated page', () => {
  const files = Array.from({ length: 120 }, (_, i) => ({
    name: `page-${i}.md`,
    markdown: `## Symptom\nRetry failed. Duplicate request. Payment failed.\n\n${Array.from({ length: 7 }, () => 'Use a consistent operation key for safe retry.').join('\n\n')}\n\n## Cause\nA changed key starts a new operation.${i < 118 ? ` [[page-${i + 1}]]` : ''}`,
  }));
  const pages = parse(files);
  const paragraphs = classifyParagraphs(pages);
  expect(paragraphs).toHaveLength(1080);
  expect(passesPruning(paragraphs)).toBe(true);
  expect(pages.every((page) => rescan(scrub(page.markdown).markdown) === 0)).toBe(true);
  const distilled = { ...distill(pages, paragraphs), emptyFieldText: 'Not found in this brain' };
  expect(distilled.omittedCount).toBeGreaterThan(0);
  expect(distilledMarkdown(distilled).length).toBeLessThanOrEqual(2000);
  const evaluation = evaluateStatic({ pack: distilled, testNames: ['unrelated test'], testCode: [] });
  expect(evaluation.passed).toBe(true);
  expect(evaluation.orphanCount).toBe(1);
  const missingField = { ...distilled, fields: { ...distilled.fields } };
  delete (missingField.fields as Partial<typeof missingField.fields>).fix;
  expect(evaluateStatic({ pack: missingField, testNames: ['unrelated test'], testCode: [] }).format).toBe(false);
  const pack = createPack(pages, {
    title: 'Guide', version: 'v1', domain: 'demo', errorSignatures: distilled.errorSignatures,
    eval: { without: 'fail', with: 'pass', recorded: true }, createdAt: '2026-01-01',
    staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] },
  });
  expect(pack.pages).toHaveLength(120);
  expect(pack.summary.length).toBeLessThanOrEqual(2000);
  expect(pack.summary).toContain('Not found in this brain');
  expect(pack.summary).toMatch(/\[page-\d+#\d+\]/);
  expect(rescan(pack.summary)).toBe(0);
});

it('keeps empty markers separate from citations and does not truncate sensitive text into the summary', () => {
  const token = 'sk_' + 'test_' + 'A'.repeat(24);
  const pages = parse([{ name: 'guide.md', markdown: `## Symptom\n${'x'.repeat(90)} ${token}` }]);
  pages[0].keep = true;
  const paragraphs = classifyParagraphs(pages).map((paragraph) => ({ ...paragraph, keep: true }));
  const pack = { ...distill(pages, paragraphs), emptyFieldText: 'Not found in this brain' };
  expect(distilledMarkdown(pack)).not.toContain(token.slice(0, 15));
  pack.fields.fix = [{ text: '', sourceId: 'guide#1' }];
  expect(distilledMarkdown(pack)).toContain('## fix\n\nNot found in this brain');
});
