import { describe, expect, it } from 'vitest';
import { createPack, parse, previewPackRedactions, type DistilledPack, type PackInput } from '../src';

function fixture() {
  const token = 'sk_' + 'test_' + 'A'.repeat(8);
  const pages = parse([
    { name: 'guide.md', markdown: `Guide [[notes]]\n\n${token} ${token}\n\nC:\\Users\\demo\\project ~/already` },
    { name: 'notes.md', markdown: 'Notes [[guide]]\n\n[REDACTED_EMAIL]' },
  ]);
  pages[0].keep = true;
  const signatures = ['retry fails', 'duplicate writes', 'race condition'];
  const distilled: DistilledPack = {
    fields: {
      symptom: [{ text: `Retry ${token} [REDACTED_STRIPE_KEY]`, sourceId: 'guide#1' }],
      cause: [{ text: 'Race condition', sourceId: 'guide#1' }],
      fix: [{ text: 'Use a unique key', sourceId: 'guide#1' }],
      avoid: [{ text: 'Avoid duplicate writes', sourceId: 'notes#1' }],
      verify: [{ text: 'Verify the result', sourceId: 'notes#1' }],
    },
    errorSignatures: signatures, sourceIds: ['guide#1', 'notes#1'],
    nodes: [{ id: 'guide', links: ['notes'] }, { id: 'notes', links: ['guide'] }],
  };
  const input: PackInput = {
    title: 'Retry guide', version: 'v1', domain: 'payments', errorSignatures: signatures,
    eval: { without: 'failed', with: 'passed', recorded: true }, createdAt: '2026-01-01',
    staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] },
  };
  return { pages, input, token };
}

describe('pack redaction preview', () => {
  it('reports occurrences in the final summary and pages with provenance', () => {
    const { pages, input, token } = fixture();
    const pack = createPack(pages, input);
    const results = previewPackRedactions(pages, input);
    expect(results.filter((item) => item.location === 'summary')).toEqual([
      { location: 'summary', symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'ambiguous' },
      { location: 'summary', symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'ambiguous' },
    ]);
    expect(results.filter((item) => typeof item.location === 'object' && item.location.pageId === 'guide')).toEqual([
      { location: { pageId: 'guide' }, symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'generated' },
      { location: { pageId: 'guide' }, symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'generated' },
      { location: { pageId: 'guide' }, symbol: '~/', kind: 'HOME_PATH', origin: 'ambiguous' },
      { location: { pageId: 'guide' }, symbol: '~/', kind: 'HOME_PATH', origin: 'ambiguous' },
    ]);
    expect(results).toContainEqual({ location: { pageId: 'notes' }, symbol: '[REDACTED_EMAIL]', kind: 'EMAIL', origin: 'existing' });
    expect(JSON.stringify(results)).not.toContain(token);
    for (const item of results) {
      const text = item.location === 'summary' ? pack.summary : pack.pages.find((page) => page.id === (item.location as { pageId: string }).pageId)!.markdown;
      expect(text).toContain(item.symbol);
    }
  });

  it('does not report an existing home shorthand as a replacement', () => {
    const { pages, input } = fixture();
    pages[0].markdown = 'Guide [[notes]]\n\n~/existing';
    expect(previewPackRedactions(pages, input).filter((item) => item.kind === 'HOME_PATH')).toEqual([]);
  });

  it('tracks existing numbered markers after output normalization', () => {
    const { pages, input, token } = fixture();
    pages[0].markdown = `Guide [[notes]]\n\n${token} [REDACTED_STRIPE_KEY_9] [REDACTED_EMAIL_3]`;
    const entries = previewPackRedactions(pages, input).filter((item) => typeof item.location === 'object' && item.location.pageId === 'guide');
    expect(entries).toEqual([
      { location: { pageId: 'guide' }, symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'ambiguous' },
      { location: { pageId: 'guide' }, symbol: '[REDACTED_STRIPE_KEY]', kind: 'STRIPE_KEY', origin: 'ambiguous' },
      { location: { pageId: 'guide' }, symbol: '[REDACTED_EMAIL]', kind: 'EMAIL', origin: 'existing' },
    ]);
  });

  it('does not cut a marker during summary truncation', () => {
    const { pages, input } = fixture();
    const fields = input.staticEvaluation.distilled.fields;
    fields.cause = [{ text: 'a'.repeat(1800) + '[REDACTED_EMAIL]' + 'b'.repeat(1800), sourceId: 'guide#1' }];
    const pack = createPack(pages, input);
    const markers = previewPackRedactions(pages, input);
    expect(pack.summary.length).toBeLessThanOrEqual(2000);
    expect(pack.summary).not.toMatch(/\[REDACTED(?:_[A-Z_]*)?(?:…|\s)/);
    expect(markers.every((item) => item.location !== 'summary' || pack.summary.includes(item.symbol))).toBe(true);
  });

  it('rejects a partial marker in the final output', () => {
    const { pages, input } = fixture();
    pages[1].markdown += '\n[REDACTED_EMAIL';
    expect(() => createPack(pages, input)).toThrow('Incomplete redaction marker');
    expect(() => previewPackRedactions(pages, input)).toThrow('Incomplete redaction marker');
  });
});
