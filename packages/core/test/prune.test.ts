import { describe, expect, it } from 'vitest';
import { parse } from '../src';
import { classifyParagraphs, hasUnconfirmedParagraphs, passesPruning } from '../src/prune';

describe('paragraph pruning', () => {
  it('splits blank lines and applies the page rules to each paragraph', () => {
    const paragraphs = classifyParagraphs(parse([{ name: 'guide.md', markdown: 'Retry safely.\n\nstandup notes\n\nCall +1 555 123 4567\n\nKey: ' + 'sk_' + 'test_' + 'A'.repeat(8) }]));
    expect(paragraphs.map(({ id, class: kind, keep }) => [id, kind, keep])).toEqual([
      ['guide#1', 'expertise', true], ['guide#2', 'personal', false],
      ['guide#3', 'customer', false], ['guide#4', 'secret', false],
    ]);
    expect(paragraphs.every(({ confidence, reason }) => confidence >= 0 && confidence <= 1 && reason.length > 0 && !reason.includes('\n'))).toBe(true);
    expect(passesPruning(paragraphs)).toBe(true);
    expect(passesPruning(paragraphs.map((p) => p.class === 'secret' ? { ...p, keep: true } : p))).toBe(false);
  });

  it('requires confirmation only when all incoming links are from personal or customer pages', () => {
    const pages = parse([
      { name: 'standup.md', markdown: '[[ambiguous]] [[shared]]' },
      { name: 'customer-notes.md', markdown: '[[ambiguous]]' },
      { name: 'guide.md', markdown: '[[shared]]' },
      { name: 'ambiguous.md', markdown: 'An incident.\r\n \r\nA resolution.' },
      { name: 'shared.md', markdown: 'Shared guidance.' },
      { name: 'unlinked.md', markdown: 'Independent guidance.' },
    ]);
    const paragraphs = classifyParagraphs(pages);
    const ambiguous = paragraphs.filter((p) => p.pageId === 'ambiguous');
    expect(ambiguous.map((p) => p.id)).toEqual(['ambiguous#1', 'ambiguous#2']);
    expect(ambiguous.every((p) => p.confidence < 0.7)).toBe(true);
    expect(paragraphs.filter((p) => p.pageId === 'shared' || p.pageId === 'unlinked').every((p) => p.confidence >= 0.7)).toBe(true);
    expect(hasUnconfirmedParagraphs(paragraphs)).toBe(true);
    expect(passesPruning(paragraphs)).toBe(false);
    expect(passesPruning(paragraphs.map((p) => ({ ...p, confirmed: true })))).toBe(true);
    expect(hasUnconfirmedParagraphs([{ ...ambiguous[0], confidence: 0.7 }])).toBe(false);
  });
});
