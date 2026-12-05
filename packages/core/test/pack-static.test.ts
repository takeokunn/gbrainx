import { describe, expect, it } from 'vitest';
import { createPack, distilledMarkdown, parse, type DistilledPack, type PackInput } from '../src';

const pages = parse([
  { name: 'guide.md', markdown: '# Guide\n\nSee [[notes]].' },
  { name: 'notes.md', markdown: '# Notes\n\nSee [[guide]].' },
]);
const distilled: DistilledPack = {
  fields: {
    symptom: [{ text: 'Retry fails', sourceId: 'guide#1' }],
    cause: [{ text: 'Race condition', sourceId: 'guide#1' }],
    fix: [{ text: 'Use a unique key', sourceId: 'guide#1' }],
    avoid: [{ text: 'Avoid duplicate writes', sourceId: 'notes#1' }],
    verify: [{ text: 'Verify the result', sourceId: 'notes#1' }],
  },
  errorSignatures: ['retry fails', 'duplicate writes', 'race condition'],
  sourceIds: ['guide#1', 'notes#1'],
  nodes: [{ id: 'guide', links: ['notes'] }, { id: 'notes', links: ['guide'] }],
};
const input: PackInput = {
  title: 'Retry guide', version: 'v1', domain: 'payments', errorSignatures: distilled.errorSignatures,
  eval: { without: 'failed', with: 'passed', recorded: true }, createdAt: '2026-01-01',
  staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] },
};

describe('createPack static evaluation', () => {
  it('evaluates the exact edited summary that it returns', () => {
    const pack = createPack(pages, input);
    expect(pack.summary).toBe(distilledMarkdown(distilled));
  });

  it('bounds the final summary without cutting its citation', () => {
    const long = { ...distilled, fields: { ...distilled.fields, cause: [{ text: 'a'.repeat(3000), sourceId: 'guide#1' }] } };
    const pack = createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: long } });
    expect(pack.summary.length).toBeLessThanOrEqual(2000);
    expect(pack.summary).toContain('… [guide#1]');
  });

  it('rejects keywords removed by summary truncation', () => {
    const long = { ...distilled, fields: { ...distilled.fields, cause: [{ text: `${'a'.repeat(3000)} sentinel`, sourceId: 'guide#1' }] } };
    expect(() => createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: long, keywords: ['sentinel', 'Verify the result'] } })).toThrow('Static evaluation failed');
  });

  it('allows a personal paragraph explicitly retained by the author', () => {
    const retained = parse([
      { name: 'guide.md', markdown: '# Guide\n\nSee [[notes]].\n\nstandup notes about retries.' },
      { name: 'notes.md', markdown: '# Notes\n\nSee [[guide]].' },
    ]);
    retained[0].keep = true;
    retained[0].class = 'expertise';
    const edited = { ...distilled, fields: { ...distilled.fields, cause: [{ text: 'standup notes about retries', sourceId: 'guide#3' }] } };
    expect(createPack(retained, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: edited } }).summary).toContain('standup notes about retries [guide#3]');
  });

  it('requires evaluation inputs', () => {
    expect(() => createPack(pages, { ...input, staticEvaluation: undefined } as never)).toThrow('Static evaluation input is required');
    expect(() => createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, testNames: [] } })).toThrow('Static evaluation input is required');
  });

  it('rejects missing fields and forged citations', () => {
    const blank = { ...distilled, fields: { ...distilled.fields, cause: [] } };
    expect(() => createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: blank } })).toThrow('Static evaluation failed');
    const forged = { ...distilled, fields: { ...distilled.fields, cause: [{ text: 'Fake', sourceId: 'missing#1' }] } };
    expect(() => createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: forged } })).toThrow('Static evaluation failed');
  });

  it('rejects citations to a paragraph classified as customer information', () => {
    const unsafe = parse([
      { name: 'guide.md', markdown: '# Guide\n\nSee [[notes]].\n\nCall +1 (212) 555-0100.' },
      { name: 'notes.md', markdown: '# Notes\n\nSee [[guide]].' },
    ]);
    unsafe[0].keep = true;
    const changed = { ...distilled, fields: { ...distilled.fields, cause: [{ text: 'Race condition', sourceId: 'guide#3' }] } };
    expect(() => createPack(unsafe, input)).not.toThrow();
    expect(() => createPack(unsafe, { ...input, staticEvaluation: { ...input.staticEvaluation, distilled: changed } })).toThrow('Static evaluation failed');
  });

  it('rejects test content in the final summary or pages', () => {
    for (const testNames of [['Retry fails'], ['See [[notes]]']]) {
      expect(() => createPack(pages, { ...input, staticEvaluation: { ...input.staticEvaluation, testNames } })).toThrow('Static evaluation failed');
    }
  });
});
