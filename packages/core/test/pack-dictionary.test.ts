import { describe, expect, it } from 'vitest';
import { buildForbiddenDictionary, createPack, parse, rescan, type DistilledPack, type Page, type PackInput } from '../src';

const input = {
  title: 'Reliable retries', version: 'v1', domain: 'payments',
  errorSignatures: ['retry failure', 'duplicate request', 'payment failure'],
  eval: { without: 'failed', with: 'passed', recorded: true as const },
  createdAt: '2026-01-01T00:00:00Z',
};

function makePack(pages: Page[], options: Omit<PackInput, 'staticEvaluation'>) {
  const retained = pages.find((page) => page.keep)!;
  const connected = pages.map((page) => page === retained ? { ...page, links: [...page.links, 'support'] } : page);
  connected.push({ id: 'support', title: 'Support', markdown: '# Support\n\n[[guide]]', links: [retained.id], class: 'expertise', keep: true });
  const fields = Object.fromEntries(['symptom', 'cause', 'fix', 'avoid', 'verify'].map((field) => [field, [{ text: retained.markdown, sourceId: `${retained.id}#1` }]])) as DistilledPack['fields'];
  return createPack(connected, { ...options, staticEvaluation: { distilled: { fields, errorSignatures: options.errorSignatures, sourceIds: [], nodes: [] }, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] } });
}

describe('createPack forbidden dictionary', () => {
  it('redacts shared words from excluded pages in the pack body, summary and pages', () => {
    const terms = Array.from({ length: 24 }, (_, i) => `Term${String.fromCharCode(65 + i)}`);
    const pages = parse([
      { name: 'guide.md', markdown: `# Guide\n\n## fix\n${terms.join(' ')}` },
      { name: 'private.md', markdown: `# Private\n${terms.join(' ')}` },
    ]);
    pages[1].keep = false;
    const dictionary = buildForbiddenDictionary([pages[1]], [pages[0].markdown]);
    expect(dictionary.shared).toHaveLength(24);
    const pack = makePack(pages, input);
    for (const text of [pack.markdown, pack.summary, ...pack.pages.map((page) => page.markdown)]) {
      expect(terms.every((term) => !text.includes(term))).toBe(true);
      expect(rescan(text, dictionary)).toBe(0);
    }
    expect(pack.markdown).toContain('[REDACTED_NAME_1]');
    expect(pack.pages[0].markdown).toContain('[REDACTED_NAME_1]');
  });

  it.each(['title', 'domain', 'errorSignatures', 'eval', 'page id'])('rejects forbidden terms in %s', (field) => {
    const pages = parse([
      { name: field === 'page id' ? 'Private.md' : 'guide.md', markdown: '# Guide\n\n## fix\nRetry safely.' },
      { name: 'private.md', markdown: '# Private\nDetails.' },
    ]);
    pages[1].keep = false;
    const options = {
      ...input,
      title: field === 'title' ? 'Private guide' : input.title,
      domain: field === 'domain' ? 'Private' : input.domain,
      errorSignatures: field === 'errorSignatures' ? ['Private failure'] : input.errorSignatures,
      eval: field === 'eval' ? { ...input.eval, with: 'Private' } : input.eval,
    };
    expect(() => makePack(pages, options)).toThrow('Sensitive data in pack metadata');
  });

  it('redacts forbidden wikilink targets', () => {
    const pages = parse([
      { name: 'guide.md', markdown: '# Guide\n\n## fix\nSee [[Private]].' },
      { name: 'private.md', markdown: '# Private\nDetails.' },
    ]);
    pages[1].keep = false;
    const pack = makePack(pages, input);
    expect(pack.markdown).not.toContain('[[Private]]');
    expect(pack.pages[0].markdown).not.toContain('[[Private]]');
  });

  it('accepts a gate dictionary for terms unavailable in retained pages', () => {
    const pages = parse([{ name: 'guide.md', markdown: '# Guide\n\n## fix\nUse Restricted carefully.' }]);
    const forbiddenDictionary = { terms: ['Restricted'], shared: ['Restricted'] };
    expect(makePack(pages, { ...input, forbiddenDictionary }).markdown).not.toContain('Restricted');
    expect(makePack(pages, input).pages).toHaveLength(2);
  });

  it('preserves an API identifier that contains an excluded word', () => {
    const pages = parse([
      { name: 'guide.md', markdown: '# Guide\n\n## fix\nUse orderKey for retries.' },
      { name: 'private.md', markdown: '# Private\nKey' },
    ]);
    pages[1].keep = false;
    const pack = makePack(pages, input);
    expect(pack.markdown).toContain('orderKey');
    expect(pack.pages[0].markdown).toContain('orderKey');
    expect(pack.summary).toContain('orderKey');
  });
});
