import { describe, expect, it } from 'vitest';
import { parse } from '../src';
import { classifyParagraphs } from '../src/prune';
import { checkDistillation, distill, distilledMarkdown, evaluateKeywords, evaluateStatic, largestConnectedComponent } from '../src/distill';

const pages = parse([
  { name: 'first.md', markdown: '## 症状\nPayment failed 123 src/log. Retry failed. Duplicate request.\n\n## 原因\nThe key differs.\n\n## 直し方\nUse orderKey. [[second]]' },
  { name: 'second.md', markdown: '## Avoid\nAvoid retries without a key.\n\n## Verify\nCheck event.id. [[first]]' },
]);

function example() { return distill(pages); }

describe('distillation', () => {
  it('extracts the five headings with paragraph citations and normalized signatures', () => {
    const pack = example();
    expect(pack.fields.symptom).toEqual([{ text: 'Payment failed 123 src/log. Retry failed. Duplicate request.', sourceId: 'first#1' }]);
    expect(pack.fields.cause[0].sourceId).toBe('first#2');
    expect(pack.fields.fix[0].sourceId).toBe('first#3');
    expect(pack.fields.avoid[0].sourceId).toBe('second#1');
    expect(pack.fields.verify[0].sourceId).toBe('second#2');
    expect(pack.errorSignatures).toEqual(['Payment failed', 'Retry failed', 'Duplicate request']);
    expect(distilledMarkdown(pack)).toContain('Retry failed. [first#1]');
    expect(distilledMarkdown(pack)).toContain('Duplicate request. [first#1]');
    expect(distilledMarkdown(pack)).toContain('Check event.id. [second#2]');
    expect(checkDistillation(pack)).toEqual({ cited: true, withinLength: true, connected: true, isolatedPageIds: [], passed: true });
  });

  it('leaves unmatched fields empty and omits dropped paragraphs', () => {
    const paragraphs = classifyParagraphs(pages);
    paragraphs.find((paragraph) => paragraph.id === 'first#2')!.keep = false;
    const pack = distill(pages, paragraphs);
    expect(pack.fields.cause).toEqual([]);
    expect(distilledMarkdown(pack)).not.toContain('The key differs');
    expect(evaluateStatic({ pack, testNames: [], testCode: [] }).format).toBe(false);
  });

  it('fails missing or invalid citations, excessive length and isolated nodes', () => {
    const pack = example();
    pack.fields.fix[0].sourceId = 'missing#1';
    expect(checkDistillation(pack).cited).toBe(false);
    pack.fields.fix[0].sourceId = 'first#3';
    pack.fields.fix[0].text = 'x'.repeat(8001);
    expect(checkDistillation(pack).withinLength).toBe(false);
    pack.nodes.push({ id: 'isolated', links: [] });
    expect(checkDistillation(pack).connected).toBe(false);
    expect(checkDistillation(pack).isolatedPageIds).toEqual(['isolated']);
    expect(evaluateStatic({ pack, testNames: [], testCode: [] }).isolatedPageIds).toEqual(['isolated']);
  });

  it('suggests the largest component without changing the isolated-node gate', () => {
    const nodes = [
      { id: 'other', links: ['missing'] }, { id: 'path/a', links: ['b'] },
      { id: 'path/b', links: ['c'] }, { id: 'path/c', links: [] },
      { id: 'second-a', links: ['second-b'] }, { id: 'second-b', links: [] },
    ];
    expect(largestConnectedComponent(nodes)).toEqual(['path/a', 'path/b', 'path/c']);
    const pack = example(); pack.nodes = nodes;
    expect(checkDistillation(pack).isolatedPageIds).toEqual(['other']);
    expect(checkDistillation(pack).connected).toBe(false);
    expect(largestConnectedComponent([])).toEqual([]);
  });

  it('suggests cited text for each empty field while excluding forbidden sentences', () => {
    const source = parse([
      { name: 'guide.md', markdown: 'A clean error happened. ProjectSecret must stay private. Safe retry works. ExtraSecret must not be suggested.' },
      { name: 'private.md', markdown: '# ProjectSecret\n\nPrivate details.' },
    ]);
    source[1].keep = false;
    const pack = distill(source, undefined, { terms: ['ExtraSecret'], shared: [] });
    expect(new Set(pack.fallbackCandidates?.map(({ field }) => field))).toEqual(new Set(['symptom', 'cause', 'fix', 'avoid', 'verify']));
    expect(pack.fallbackCandidates?.every(({ confidence, sourceId, text }) => confidence < 0.7 && sourceId === 'guide#1' && !text.includes('ProjectSecret') && !text.includes('ExtraSecret'))).toBe(true);
    expect(pack.errorSignatures).toEqual(['A clean error happened', 'Safe retry works']);
    expect(Object.values(pack.fields).every((value) => value.length === 0)).toBe(true);
  });

  it('rejects forbidden terms introduced by signature normalization', () => {
    const source = parse([{ name: 'guide.md', markdown: 'Acme12Corp issue. Ordinary retry failed.' }]);
    const pack = distill(source, undefined, { terms: ['Acme Corp'], shared: [] });
    expect(pack.fallbackCandidates?.some(({ text }) => text.includes('Acme12Corp'))).toBe(true);
    expect(pack.errorSignatures).toEqual(['Ordinary retry failed']);
    const headed = parse([{ name: 'guide.md', markdown: '## Symptom\nAcme12Corp issue. Ordinary retry failed.' }]);
    expect(distill(headed, undefined, { terms: ['Acme Corp'], shared: [] }).errorSignatures).toEqual(['Ordinary retry failed']);
  });
});

describe('evaluation', () => {
  it('passes a complete pack and checks all keywords', () => {
    const pack = example();
    expect(evaluateStatic({ pack, testNames: ['unrelated test'], testCode: ['assert(false)'] }).passed).toBe(true);
    expect(evaluateKeywords(distilledMarkdown(pack), ['orderKey', 'event.id'])).toEqual({ passed: true, missing: [] });
    expect(evaluateKeywords(distilledMarkdown(pack), ['orderKey', 'absent'])).toEqual({ passed: false, missing: ['absent'] });
    expect(evaluateKeywords(distilledMarkdown(pack), []).passed).toBe(false);
  });

  it('rejects copied test material and rescans the body and dictionary', () => {
    const pack = example();
    expect(evaluateStatic({ pack, testNames: ['Duplicate request'], testCode: [] }).copying).toBe(false);
    expect(evaluateStatic({ pack, testNames: [], testCode: ['Use orderKey'] }).copying).toBe(false);
    expect(evaluateStatic({ pack, testNames: [], testCode: [], dictionary: { terms: ['orderKey'], shared: [] } }).rescan).toBe(false);
    pack.fields.fix[0].text = 'sk_' + 'test_' + 'A'.repeat(8);
    expect(evaluateStatic({ pack, testNames: [], testCode: [] }).rescan).toBe(false);
  });
});
