import { describe, expect, it } from 'vitest';
import { classifyParagraphs, createPack, distill, parse, passesPruning, rescan, type Page } from '../src';

function inputFor(pages: Page[]) {
  const distilled = distill(pages);
  for (const field of ['symptom', 'cause', 'fix', 'avoid', 'verify'] as const) distilled.fields[field] = [{ text: 'Example guidance', sourceId: 'notes#1' }];
  distilled.errorSignatures = ['failure', 'retry problem', 'other error'];
  return { title: 'Guide', version: 'v1', domain: 'demo', errorSignatures: distilled.errorSignatures, eval: { without: 'fail', with: 'pass', recorded: true as const }, createdAt: '2026-01-01', staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] } };
}

describe('pack pages and purchased inputs', () => {
  it('scrubs kept pages and derives a bounded, scrubbed five-field summary', () => {
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    const markdown = `## 症状\nFailed request. [[notes]]\n\n## 原因\n${secret}\n\n## 直し方\nUse a key.\n\n## 避ける\nDo not retry.\n\n## 確認\nCheck results.`;
    const pages = parse([{ name: 'guide.md', markdown }, { name: 'notes.md', markdown: '# Notes\n\nSee [[guide]].' }]);
    pages[0].keep = true;
    const pack = createPack(pages, inputFor(pages));
    expect(pack.pages).toHaveLength(2);
    expect(pack.pages[0].id).toBe('guide');
    expect(pack.pages[0].markdown).toContain('[REDACTED_STRIPE_KEY]');
    expect(pack.pages[0].markdown).not.toContain(secret);
    expect(pack.summary.length).toBeLessThanOrEqual(2000);
    for (const field of ['symptom', 'cause', 'fix', 'avoid', 'verify']) expect(pack.summary).toContain(`## ${field}`);
    expect(pack.summary).not.toContain(secret);
    expect(rescan(pack.summary)).toBe(0);
    expect(rescan(pack.pages[0].markdown)).toBe(0);
  });

  it('truncates an oversized summary without truncating its source', () => {
    const pages = parse([{ name: 'guide.md', markdown: `## 症状\n${'a'.repeat(3000)}\n\n[[notes]]` }, { name: 'notes.md', markdown: '# Notes\n\n[[guide]]' }]);
    const input = inputFor(pages);
    input.staticEvaluation.distilled.fields.symptom[0].text = 'a'.repeat(3000);
    const pack = createPack(pages, input);
    expect(pack.summary.length).toBeLessThanOrEqual(2000);
    expect(pack.summary).toContain('…');
    expect(pack.pages[0].markdown).toBe(pages[0].markdown);
  });

  it('classifies imported frontmatter and excludes purchased pages even if forced to keep', () => {
    const pages = parse([
      { name: 'bought.md', markdown: '---\nsource: gbrainx # imported\n---\n\nPurchased text.' },
      { name: 'guide.md', markdown: '## Fix\nOriginal text. [[notes]]' },
      { name: 'notes.md', markdown: '# Notes\n\n[[guide]]' },
    ]);
    expect(pages[0].class).toBe('purchased');
    expect(pages[0].keep).toBe(false);
    const paragraphs = classifyParagraphs(pages);
    expect(paragraphs.filter((paragraph) => paragraph.pageId === 'bought').every((paragraph) => paragraph.class === 'purchased' && !paragraph.keep)).toBe(true);
    expect(passesPruning(paragraphs.map((paragraph) => paragraph.pageId === 'bought' ? { ...paragraph, keep: true } : paragraph))).toBe(false);
    pages[0].keep = true;
    pages[0].class = 'expertise';
    const pack = createPack(pages, inputFor(pages));
    expect(pack.nodes).toEqual(['guide', 'notes']);
    expect(pack.pages.map((page) => page.id)).toEqual(['guide', 'notes']);
    expect(pack.markdown).not.toContain('Purchased text.');
    expect(pack.summary).not.toContain('Purchased text.');
  });
});
