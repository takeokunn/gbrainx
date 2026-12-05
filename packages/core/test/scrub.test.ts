import { describe, expect, it } from 'vitest';
import { canaries } from '../../../samples/brain-canary/canaries';
import { buildForbiddenDictionary, rescan, scrubDetailed } from '../src/scrub';
import type { Page } from '../src';

describe('layered scrubbing', () => {
  it('matches ASCII dictionary terms at alphanumeric boundaries only', () => {
    const dictionary = { terms: ['Key', '日本語'], shared: [] };
    const input = 'orderKey Key Key! (Key) Key2 2Key _Key_ key 日本語文';
    const result = scrubDetailed(input, dictionary);
    expect(result.markdown).toBe('orderKey [REDACTED_NAME_1] [REDACTED_NAME_1]! ([REDACTED_NAME_1]) Key2 2Key _[REDACTED_NAME_1]_ key [REDACTED_NAME_2]文');
    expect(result.changes.filter(({ kind }) => kind === 'NAME')).toHaveLength(5);
    expect(result.remaining).toBe(0);
    expect(rescan('orderKey Key2 2Key key', dictionary)).toBe(0);
    expect(rescan('orderKey Key!', dictionary)).toBe(1);
  });
  it('detects and removes all twenty canaries and passes a fresh scan', () => {
    expect(canaries).toHaveLength(20);
    for (const canary of canaries) {
      const result = scrubDetailed(canary);
      expect(result.changes.length, canary).toBeGreaterThan(0);
      expect(result.markdown).not.toContain(canary);
      expect(result.remaining).toBe(0);
      expect(rescan(result.markdown)).toBe(0);
    }
  });

  it('uses stable labels for repeated values and returns a reviewable diff', () => {
    const first = 'sk_' + 'test_' + 'EXAMPLE12';
    const second = 'sk_' + 'test_' + 'EXAMPLE34';
    const result = scrubDetailed(`${first} ${second} ${first}`);
    expect(result.markdown).toBe('[REDACTED_STRIPE_KEY_1] [REDACTED_STRIPE_KEY_2] [REDACTED_STRIPE_KEY_1]');
    expect(result.changes.map(({ before }) => before)).toEqual([first, second, first]);
    expect(result.remaining).toBe(0);
  });

  it('preserves dictionary ordering, overlaps, duplicates and replacement labels', () => {
    const dictionary = { terms: ['absent', 'AlphaBeta', 'Alpha', 'Beta', 'AlphaBeta', 'REDACTED'], shared: [] };
    const result = scrubDetailed('AlphaBeta Alpha Beta AlphaBeta', dictionary);
    expect(result.markdown).toBe('[REDACTED_NAME_1] [REDACTED_NAME_2] [REDACTED_NAME_3] [REDACTED_NAME_1]');
    expect(result.changes.map(({ before, after }) => [before, after])).toEqual([
      ['AlphaBeta', '[REDACTED_NAME_1]'], ['AlphaBeta', '[REDACTED_NAME_1]'],
      ['Alpha', '[REDACTED_NAME_2]'], ['Beta', '[REDACTED_NAME_3]'],
    ]);
    expect(result.remaining).toBe(0);
    expect(rescan(result.markdown, dictionary)).toBe(0);
  });

  it('derives forbidden terms and reports terms shared with kept paragraphs', () => {
    const page: Page = { id: 'internal-note', title: 'ExampleProject', markdown: 'ExampleProject uses WidgetServer.', links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], ['ExampleProject fixes timeouts.']);
    expect(dictionary.terms).toEqual(expect.arrayContaining(['internal-note', 'ExampleProject', 'WidgetServer']));
    expect(dictionary.shared).toContain('ExampleProject');
    const result = scrubDetailed('ExampleProject fixes timeouts.', dictionary);
    expect(result.markdown).toBe('[REDACTED_NAME_1] fixes timeouts.');
    expect(result.remaining).toBe(0);
  });

  it('handles long adversarial connection strings without an at sign', () => {
    const input = `db://user:${'a'.repeat(100_000)}`;
    const start = performance.now();
    scrubDetailed(input);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('removes complete long values and does not rescan replacement labels as names', () => {
    const value = 'x'.repeat(1000);
    for (const source of [`TOKEN=${value}`, `https://example.test/?token=${value}`, `db://user:${value}@host`]) {
      const result = scrubDetailed(source);
      expect(result.markdown).not.toContain(value);
      expect(result.remaining).toBe(0);
    }
    const quoted = scrubDetailed('EXAMPLE_KEY="first second"');
    expect(quoted.markdown).not.toContain('second');
    expect(quoted.remaining).toBe(0);
    const dictionary = { terms: ['NAME', 'Example'], shared: [] };
    const result = scrubDetailed('Example NAME', dictionary);
    expect(result.markdown).toBe('[REDACTED_NAME_2] [REDACTED_NAME_1]');
    expect(result.remaining).toBe(0);
  });
});
