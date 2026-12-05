import { describe, expect, it } from 'vitest';
import { createPack, parse, StaticEvaluationError, type DistilledPack, type PackInput } from '../src';

function fixture() {
  const pages = parse([{ name: 'guide.md', markdown: '# Guide\n\n[[notes]]\n\nCopy this test.' }, { name: 'notes.md', markdown: '# Notes\n\n[[guide]]' }]);
  const errorSignatures = ['retry fails', 'duplicate writes', 'race condition'];
  const distilled: DistilledPack = {
    fields: {
      symptom: [{ text: 'Retry fails', sourceId: 'guide#1' }],
      cause: [{ text: 'Race condition', sourceId: 'guide#1' }],
      fix: [{ text: 'Use a unique key', sourceId: 'guide#1' }],
      avoid: [{ text: 'Avoid duplicate writes', sourceId: 'notes#1' }],
      verify: [{ text: 'Verify the result', sourceId: 'notes#1' }],
    }, errorSignatures, sourceIds: [], nodes: [],
  };
  const input: PackInput = { title: 'Retry guide', version: 'v1', domain: 'payments', errorSignatures, eval: { without: 'failed', with: 'passed', recorded: true }, createdAt: '2026-01-01', staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['Retry fails', 'Verify the result'] } };
  return { pages, input };
}

describe('static evaluation errors', () => {
  it('preserves multiple actionable reasons without exposing input text', () => {
    const { pages, input } = fixture();
    input.staticEvaluation.distilled.fields.cause = [];
    input.staticEvaluation.keywords = ['Retry fails', 'missing keyword'];
    input.staticEvaluation.testNames = ['Copy this test.'];
    try {
      createPack(pages, input);
      throw new Error('Expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(StaticEvaluationError);
      const rejected = error as StaticEvaluationError;
      expect(rejected.message).toBe('Static evaluation failed');
      expect(rejected.issues).toEqual(expect.arrayContaining([
        { code: 'format' }, { code: 'keyword_missing', location: 'summary' },
        { code: 'page_copying', location: { pageId: 'guide' } },
        { code: 'markdown_copying', location: 'markdown' },
      ]));
      expect(JSON.stringify(rejected.issues)).not.toMatch(/missing keyword|Copy this test/);
    }
  });

  it('retains the old invalid input message and reports its code', () => {
    const { pages, input } = fixture();
    expect(() => createPack(pages, { ...input, staticEvaluation: undefined } as never)).toThrow('Static evaluation input is required');
    try { createPack(pages, { ...input, staticEvaluation: undefined } as never); }
    catch (error) { expect((error as StaticEvaluationError).issues).toEqual([{ code: 'invalid_input' }]); }
  });

  it('reports keyword count and invalid entries independently', () => {
    const { pages, input } = fixture();
    input.staticEvaluation.keywords = [''];
    expect(() => createPack(pages, input)).toThrowError(StaticEvaluationError);
    try { createPack(pages, input); }
    catch (error) { expect((error as StaticEvaluationError).issues).toEqual(expect.arrayContaining([{ code: 'keyword_count' }, { code: 'keyword_invalid' }])); }
  });

  it('reports a bad citation without revealing the source content', () => {
    const { pages, input } = fixture();
    input.staticEvaluation.distilled.fields.cause[0].sourceId = 'unknown#1';
    try { createPack(pages, input); }
    catch (error) { expect((error as StaticEvaluationError).issues).toEqual([{ code: 'citations' }]); }
  });

  it('distinguishes forbidden metadata from ordinary sensitive metadata', () => {
    const { pages, input } = fixture();
    const forbidden = { ...input, title: 'Restricted guide', forbiddenDictionary: { terms: ['Restricted'], shared: [] } };
    const secret = { ...input, title: 'Contact ' + 'test' + '@example.test' };
    for (const [options, code] of [[forbidden, 'forbidden_term'], [secret, 'rescan']] as const) {
      try { createPack(pages, options); throw new Error('Expected rejection'); }
      catch (error) {
        expect(error).toBeInstanceOf(StaticEvaluationError);
        expect((error as Error).message).toBe('Sensitive data in pack metadata');
        expect((error as StaticEvaluationError).issues).toContainEqual({ code, location: 'metadata' });
      }
    }
  });

  it('reports an isolated graph separately from a format failure', () => {
    const { pages, input } = fixture();
    pages.forEach((page) => { page.links = []; });
    try { createPack(pages, input); throw new Error('Expected rejection'); }
    catch (error) {
      expect(error).toBeInstanceOf(StaticEvaluationError);
      expect((error as StaticEvaluationError).issues).toEqual([{ code: 'connected' }]);
    }
  });

  it('reports summary copying only when the specified test text matches', () => {
    const { pages, input } = fixture();
    input.staticEvaluation.testNames = ['Retry fails'];
    try { createPack(pages, input); throw new Error('Expected rejection'); }
    catch (error) {
      expect(error).toBeInstanceOf(StaticEvaluationError);
      expect((error as StaticEvaluationError).issues).toContainEqual({ code: 'summary_copying', location: 'summary' });
    }
    input.staticEvaluation.testNames = ['a different test name'];
    expect(() => createPack(pages, input)).not.toThrow();
  });
});
