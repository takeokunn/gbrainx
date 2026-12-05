import { describe, expect, it } from 'vitest';
import { canaries } from '../../../samples/brain-canary/canaries';
import { buildForbiddenDictionary, rescan, scrubDetailed, scrubOnly } from '../src/scrub';
import type { Page } from '../src';

describe('layered scrubbing', () => {
  it('preserves purchase source written as an explicit YAML key', () => {
    const input = '---\n? source\n: gbrainx\n? raw_source\n: example\n---\nbody';
    const result = scrubDetailed(input);
    expect(result.markdown).toBe('---\nsource: gbrainx\n---\nbody');
    expect(result.remaining).toBe(0);
  });
  it('removes source keys even when their values have already been redacted', () => {
    expect(scrubDetailed('---\nraw_source: [REDACTED_SOURCE]\n---\nbody').markdown).toBe('---\n---\nbody');
    expect(scrubDetailed('---\n? raw_source\n: [REDACTED_SOURCE]\n---\nbody').markdown).toBe('---\n---\nbody');
  });
  it('redacts additional source keys in ordinary, list, flow and explicit forms', () => {
    const input = '---\nsource_uri: firstvalue\n- source_url: secondvalue\nmetadata: {import_source: thirdvalue}\n? transcript_source\n: fourthvalue\n---\nbody';
    const result = scrubDetailed(input);
    for (const value of ['firstvalue', 'secondvalue', 'thirdvalue', 'fourthvalue']) expect(result.markdown).not.toContain(value);
    for (const key of ['source_uri', 'source_url', 'import_source', 'transcript_source']) expect(result.markdown).not.toContain(key);
    expect(rescan(input)).toBe(4);
    expect(result.remaining).toBe(0);
  });
  it('redacts varied YAML key syntax and commented frontmatter delimiters', () => {
    const input = '\uFEFF--- # frontmatter\nraw_source : firsthidden\n- - raw_source: secondhidden\n"raw_\\x73ource": thirdhidden\n---\nbody';
    const result = scrubDetailed(input);
    for (const value of ['firsthidden', 'secondhidden', 'thirdhidden']) expect(result.markdown).not.toContain(value);
    expect(rescan(input)).toBe(3);
    expect(result.remaining).toBe(0);
  });
  it('redacts YAML explicit source keys and their continuations', () => {
    const input = '---\n? raw_source\n: hiddenvalue\n  continuedvalue\n---\nbody';
    const result = scrubDetailed(input);
    expect(result.markdown).not.toContain('hiddenvalue');
    expect(result.markdown).not.toContain('continuedvalue');
    expect(result.markdown).not.toContain('raw_source');
    expect(rescan(input)).toBe(1);
    expect(result.remaining).toBe(0);
  });
  it('redacts source values and continuations in YAML lists', () => {
    const input = '---\nitems:\n  - raw_source: hiddenvalue\n    continuedvalue\n  - "source_path": |\n      anothersecret\n---\nbody';
    const result = scrubDetailed(input);
    expect(result.markdown).not.toContain('hiddenvalue');
    expect(result.markdown).not.toContain('continuedvalue');
    expect(result.markdown).not.toContain('anothersecret');
    expect(rescan(input)).toBe(2);
    expect(result.remaining).toBe(0);
  });
  it('keeps the purchase marker while removing its indented continuation', () => {
    const input = '---\nsource: gbrainx\n  privatevalue\n  another value\n---\nbody';
    const result = scrubDetailed(input);
    expect(result.markdown).toContain('source: gbrainx\n');
    expect(result.markdown).not.toContain('privatevalue');
    expect(result.markdown).not.toContain('another value');
    expect(rescan(input)).toBe(1);
    expect(result.remaining).toBe(0);
  });
  it('redacts plain scalar continuations, flow mappings and CR-only lines', () => {
    const input = '---\rsource: gbrainx\rraw_source: hello\r  hiddenvalue\rmetadata: {raw_source: private, source: gbrainx}\r---\rbody';
    const result = scrubDetailed(input);
    expect(result.markdown).not.toContain('hiddenvalue');
    expect(result.markdown).not.toContain('private');
    expect(result.markdown).toContain('source: gbrainx');
    expect(result.changes.some(({ before }) => before.includes('hiddenvalue'))).toBe(true);
    expect(rescan(input)).toBe(2);
    expect(result.remaining).toBe(0);
  });
  it('redacts gbrain directories beside punctuation and paths with escaped spaces', () => {
    const input = String.raw`~/.gbrain, ~/.gbrain/pages/example\ file.md`;
    const result = scrubDetailed(input);
    expect(result.markdown).toBe('[REDACTED_GBRAIN_PATH_1], [REDACTED_GBRAIN_PATH_2]');
    expect(rescan(input)).toBe(2);
    expect(result.remaining).toBe(0);
  });
  it('redacts quoted multiline values and indented or quoted source keys', () => {
    const input = `---\nsource: gbrainx # imported\n  raw_source: "first\n    second\n    third"\n'raw_source': 'fourth\n  fifth'\n"source_path": example\n---\nbody`;
    const result = scrubDetailed(input);
    expect(result.markdown).toContain('source: gbrainx # imported');
    for (const value of ['first', 'second', 'third', 'fourth', 'fifth', 'example']) expect(result.markdown).not.toContain(value);
    expect(result.changes.filter(({ kind }) => kind === 'SOURCE')).toHaveLength(3);
    expect(result.changes.some(({ before }) => before.includes('second') && before.includes('third'))).toBe(true);
    expect(rescan(input)).toBe(3);
    expect(result.remaining).toBe(0);
  });
  it('redacts source metadata and gbrain paths while preserving standalone UUIDs', () => {
    const id = '12345678-1234-1234-1234-123456789abc';
    const input = `---\nsource: gbrainx\nraw_source: ~/example/${id}.md\nsource_path: |\n  ~/example/${id}.md\n  another line\ntitle: Example\n---\n~/.gbrain/pages/${id}.md\n${id}`;
    const result = scrubDetailed(input);
    expect(result.markdown).toContain('source: gbrainx');
    expect(result.markdown).toContain(`\n${id}`);
    expect(result.markdown).not.toContain(`~/example/${id}`);
    expect(result.markdown).not.toContain('another line');
    expect(result.markdown).not.toContain(`pages/${id}`);
    expect(result.changes.find(({ kind, before }) => kind === 'SOURCE' && before.includes('another line'))).toBeDefined();
    expect(result.remaining).toBe(0);
    expect(rescan(input)).toBeGreaterThan(0);
  });

  it('respects source keys, markdown fences and path boundaries', () => {
    const input = '```yaml\n---\nsource: example\n---\n```\n---\nsource: external\nraw_source_extra: public\n---\nraw_source: public\n~/.gbrainish/example';
    const result = scrubDetailed(input);
    expect(result.markdown).toContain('source: example');
    expect(result.markdown).not.toContain('source: external');
    expect(result.markdown).toContain('raw_source_extra: public');
    expect(result.markdown).toContain('raw_source: public');
    expect(result.markdown).toContain('~/.gbrainish/example');
    expect(result.remaining).toBe(0);
  });

  it('scans long source metadata and gbrain paths within the time bound', () => {
    const input = `---\nraw_source: ${'a'.repeat(100_000)}\n---\n~/.gbrain/${'b'.repeat(100_000)}`;
    const start = performance.now();
    const result = scrubDetailed(input);
    expect(result.remaining).toBe(0);
    expect(result.markdown).not.toContain('a'.repeat(100));
    expect(result.markdown).not.toContain('b'.repeat(100));
    expect(performance.now() - start).toBeLessThan(2000);
  });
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

  it('does not treat sentence-initial function words from excluded pages as names', () => {
    const page: Page = { id: 'customer-note', title: 'Customer note', markdown: 'The Acme team reported it. This happened for Tanaka. When it failed. Use retries.', links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], ['The fix is to retry. This is safe. When it fails, use the key.']);
    for (const word of ['The', 'This', 'When', 'Use']) expect(dictionary.terms).not.toContain(word);
    expect(dictionary.terms).toEqual(expect.arrayContaining(['Acme', 'Tanaka', 'customer-note', 'Customer note']));
    const result = scrubDetailed('The fix is to retry. This is safe. Acme and Tanaka stay private.', dictionary);
    expect(result.markdown).toMatch(/^The fix is to retry\. This is safe\. \[REDACTED_NAME_\d\] and \[REDACTED_NAME_\d\] stay private\.$/);
    expect(result.markdown).not.toMatch(/Acme|Tanaka/);
    expect(result.remaining).toBe(0);
  });

  it('keeps a name that is spelled like a listed word whenever it is not at the start of a sentence', () => {
    const page: Page = { id: 'client-note', title: 'Client note', markdown: 'Our client Here signed. We met Once Pricing was Zorblax.\n- See the plan\n1. Use Tanaka\n## Then Kovacs', links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], []);
    // Here and Once follow a word, so they stay terms; Our, See and Then start a sentence, a list item or a heading.
    expect(dictionary.terms).toEqual(expect.arrayContaining(['Here', 'Once', 'Pricing', 'Zorblax', 'Tanaka', 'Kovacs']));
    for (const word of ['Our', 'See', 'Then', 'Use']) expect(dictionary.terms).not.toContain(word);
    const result = scrubDetailed('Here and Once and Zorblax were named.', dictionary);
    expect(result.markdown).not.toMatch(/Here|Once|Zorblax/);
    expect(result.remaining).toBe(0);
  });

  it('treats a listed word after a list or heading marker, or at the start of the text, as a sentence start', () => {
    const page: Page = { id: 'p', title: 'p', markdown: 'The start.\n\n  - This item\n> When quoted\n# Use headings\n3) Here we go', links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], []);
    for (const word of ['The', 'This', 'When', 'Use', 'Here']) expect(dictionary.terms).not.toContain(word);
  });

  const runbook = (n: number) => `# customer ${n}\n\nSynthetic page ${n}. This page explains db migration.\n\n## Symptom\n\nRequests fail intermittently; see [[rate-limiting-1]].\n\n## Cause\n\nThe handler derives its key from \`order.id\`. Related: [[stripe-idempotency-2]].\n\n## Fix\n\nUse the same key.\n\n## Avoid\n\nDo not generate a new identifier per attempt.\n\n## Database Migration\n\nRun it twice.`;
  const kept = [runbook(1).replace('# customer 1', '# cache invalidation 0'), 'Paragraph 0: detail in the synthetic runbook about a database migration.'];

  it('does not take section headings, labels and sentence starts of excluded pages as names', () => {
    const page: Page = { id: 'customer-8885', title: 'customer 8885', markdown: runbook(8885), links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], kept);
    expect(dictionary.terms).toEqual(expect.arrayContaining(['customer-8885', 'customer 8885']));
    for (const word of ['Synthetic', 'Symptom', 'Requests', 'Cause', 'Related', 'Fix', 'Avoid', 'Database', 'Migration']) expect(dictionary.terms).not.toContain(word);
    expect(dictionary.shared).toEqual([]);
    for (const text of kept) expect(scrubDetailed(text, dictionary).changes).toEqual([]);
  });

  it('keeps a name that starts one sentence and sits inside another, or only starts sentences', () => {
    const page: Page = { id: 'team-notes', title: 'team notes', markdown: `${runbook(1)}\n\nPriya rotated the keys. We paged Priya again.\n\nOkonkwo approved it.\n\n## Kovacs\n\nOwner: Lindqvist.`, links: [], class: 'personal', keep: false };
    const dictionary = buildForbiddenDictionary([page], [...kept, 'Priya and Okonkwo fixed it. Kovacs and Lindqvist reviewed.']);
    expect(dictionary.shared).toEqual(expect.arrayContaining(['Priya', 'Okonkwo', 'Kovacs', 'Lindqvist']));
    const result = scrubDetailed('Priya and Okonkwo fixed it. Kovacs and Lindqvist reviewed.', dictionary);
    expect(result.markdown).not.toMatch(/Priya|Okonkwo|Kovacs|Lindqvist/);
    expect(result.remaining).toBe(0);
  });

  it('keeps a name that is also an English word, wherever it starts a sentence, a list item or a heading', () => {
    const page: Page = { id: 'p', title: 'p', markdown: 'Will approved the refund. Grace\'s runbook failed.\n\nStripe charged twice.\n\n- Honey rotated keys\n\n## Misty\n\nOwner: Umbrella.', links: [], class: 'personal', keep: false };
    const retained = ['It will retry after a grace period; the stripe, honey, misty and umbrella columns drift. Will, Grace, Stripe, Honey, Misty and Umbrella agreed.'];
    const dictionary = buildForbiddenDictionary([page], retained);
    expect(dictionary.shared).toEqual(expect.arrayContaining(['Will', 'Grace', 'Stripe', 'Honey', 'Misty', 'Umbrella']));
  });

  it.each([
    ['Low Wei wrote the post.', 'Low'],
    ['Draft acquired Acme.', 'Draft'],
    ['Workers run at the edge.', 'Workers'],
    ['Pages deploys static sites.', 'Pages'],
    ['## Checkout\n\nThe team shipped it.', 'Checkout'],
  ])('keeps a name that only starts a sentence or a heading of an excluded page: %j', (markdown, name) => {
    const page: Page = { id: 'private-note', title: 'private note', markdown, links: [], class: 'personal', keep: false };
    const kept = `We moved to ${name} last year.`;
    const dictionary = buildForbiddenDictionary([page], [kept]);
    expect(dictionary.shared).toContain(name);
    const result = scrubDetailed(kept, dictionary);
    expect(result.markdown).not.toContain(name);
    expect(result.remaining).toBe(0);
  });

  it('scrubs with the dictionary as it is now, even when its terms change after an earlier scrub', () => {
    const dictionary = { terms: ['Foo'], shared: [] as string[] };
    expect(scrubOnly('Foo', dictionary).markdown).toBe('[REDACTED_NAME_1]');
    (dictionary.terms as string[]).push('Bar');
    expect(scrubOnly('Bar', dictionary).markdown).toBe('[REDACTED_NAME_1]');
    expect(scrubDetailed('Bar', dictionary).remaining).toBe(0);
    expect(rescan('Bar', dictionary)).toBeGreaterThan(0);
    const stale = { terms: ['Foo'], shared: [] as string[] };
    expect(rescan('Bar', stale)).toBe(0);
    (stale.terms as string[]).push('Bar');
    expect(rescan('Bar', stale)).toBeGreaterThan(0);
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
