import { describe, expect, it } from 'vitest';
import { classify, createPack, distill, parse } from '../src';

const input = {
  title: 'payment-retry-investigation-notes', version: 'v1', domain: 'payments',
  errorSignatures: ['duplicate charge'], eval: { without: 'not recorded', with: 'not recorded', recorded: true as const },
  createdAt: '2026-01-01',
};

describe('realistic document shapes', () => {
  it('accepts long slug metadata and keeps slug wikilinks', () => {
    const pages = parse([{ name: 'payment-processing-retry-investigation-notes.md', markdown: '# Payment retry investigation\n\nSee [[payment-processing-retry-investigation-notes]].' }]);
    const pack = createPack(pages, input);
    expect(pack.nodes).toEqual(['payment-processing-retry-investigation-notes']);
    expect(pack.markdown).toContain('[[payment-processing-retry-investigation-notes]]');
  });

  it('caps summary without discarding later fields', () => {
    const long = 'a useful explanation '.repeat(45);
    const sections = ['症状', '原因', '直し方', '避ける', '確認'].map((heading) => `## ${heading}\n${long}`);
    const pages = parse([{ name: 'notes.md', markdown: sections.join('\n\n') }]);
    const pack = createPack(pages, input);
    expect(pack.summary.length).toBeLessThanOrEqual(2000);
    for (const field of ['symptom', 'cause', 'fix', 'avoid', 'verify']) expect(pack.summary).toContain(`## ${field}`);
    expect(pack.summary).toContain('…');
  });

  it('offers cited, low confidence candidates without filling unknown fields', () => {
    const pages = parse([{ name: 'general-notes.md', markdown: '# Retry notes\n\nRepeated requests can charge twice. Use an idempotency key.' }]);
    const result = distill(pages);
    expect(result.fallbackCandidates?.length).toBeGreaterThan(0);
    expect(result.fallbackCandidates?.every((item) => item.confidence < 0.7 && result.sourceIds.includes(item.sourceId))).toBe(true);
    expect(result.errorSignatures.length).toBeGreaterThan(0);
    expect(Object.values(result.fields).every((entries) => entries.length === 0)).toBe(true);
    expect(createPack(pages, { ...input, errorSignatures: result.errorSignatures }).summary.length).toBeLessThanOrEqual(2000);
  });

  it('offers search candidates when the only recognized heading is verify', () => {
    const pages = parse([{ name: 'checks.md', markdown: '## Verify\nCompare the resulting charge and retry the operation.' }]);
    const result = distill(pages);
    expect(result.fields.symptom).toEqual([]);
    expect(result.fields.verify).toHaveLength(1);
    expect(result.fallbackCandidates?.[0].confidence).toBeLessThan(0.7);
    expect(result.errorSignatures).not.toEqual([]);
  });

  it('does not classify a home path alone as a secret', () => {
    const [page] = parse([{ name: 'reference.md', markdown: 'Local notes: /ho' + 'me/example/docs/guide.md' }]);
    expect(classify(page)).toBe('expertise');
    const token = 'sk_' + 'test_' + 'a1B2c3D4';
    expect(classify({ ...page, markdown: `${page.markdown}\n${token}` })).toBe('secret');
  });
});
