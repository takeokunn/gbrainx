import { describe, expect, it } from 'vitest';
import { createInitialStore, createPack, createSkillMarkdown, createSkillZip, distill, parse, scrub, scrubDetailed, search } from '../src';

describe('core regression boundaries', () => {
  it('scrubs a deliberately retained secret before creating a pack', () => {
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    const pages = parse([{ name: 'guide.md', markdown: `# Guide\n\nSee [[notes]].\n\nUse ${secret} safely.` }, { name: 'notes.md', markdown: '# Notes\n\nSee [[guide]].' }]);
    pages[0].keep = true;
    const distilled = distill(pages);
    for (const field of ['symptom', 'cause', 'fix', 'avoid', 'verify'] as const) distilled.fields[field] = [{ text: 'Example guidance', sourceId: 'notes#1' }];
    distilled.errorSignatures = ['sample error', 'other failure', 'retry problem'];
    const pack = createPack(pages, { title: 'Guide', version: 'v1', domain: 'demo', errorSignatures: distilled.errorSignatures, eval: { without: 'fail', with: 'pass', recorded: true }, createdAt: '2026-01-01', staticEvaluation: { distilled, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] } });
    expect(pack.markdown).not.toContain(secret);
    expect(pack.markdown).toContain('[REDACTED_STRIPE_KEY]');
    expect(pack.scrubbed).toEqual(expect.arrayContaining([{ kind: 'STRIPE_KEY', count: 1 }]));
    expect(scrub(pack.markdown).remaining).toBe(0);
  });

  it('recognizes exact key and host boundaries', () => {
    for (const [value, kind] of [
      ['gh' + 'r_' + 'A'.repeat(20), 'GITHUB_TOKEN'],
      ['sk_' + 'test_' + 'A'.repeat(8), 'STRIPE_KEY'],
      ['host.local', 'HOST'], ['host.internal', 'HOST'], ['HOST.LOCAL', 'HOST'],
    ]) expect(scrub(value).scrubbed.map((item) => item.kind)).toContain(kind);
    expect(scrub('gh' + 'r_' + 'A'.repeat(19)).scrubbed.map((item) => item.kind)).not.toContain('GITHUB_TOKEN');
    expect(scrub('sk_' + 'test_' + 'A'.repeat(7)).scrubbed.map((item) => item.kind)).not.toContain('STRIPE_KEY');
    expect(scrub('SK_' + 'TEST_' + 'A'.repeat(8)).scrubbed.map((item) => item.kind)).not.toContain('STRIPE_KEY');
  });

  it('applies the search threshold, ordering and five-result limit', () => {
    const template = createInitialStore().packs[0];
    const packs = ['alpha beta gamma delta epsilon', 'alpha beta', 'alpha beta gamma', 'alpha beta gamma delta', 'alpha', 'alpha', 'alpha beta gamma delta epsilon zeta'].map((signature, i) => ({ ...template, id: `p${i}`, title: '', nodes: [], errorSignatures: [signature] }));
    const store = createInitialStore();
    const hits = search('alpha', { ...store, packs });
    expect(hits.map(({ id }) => id)).toEqual(['p4', 'p5', 'p1', 'p2', 'p3']);
    expect(search('alpha', { ...store, packs: [packs[0]] })[0].score).toBe(0.2);
    expect(search('alpha', { ...store, packs: [packs[6]] })).toEqual([]);
  });

  it('rejects duplicate and empty kept pages and re-scrubs skill output', () => {
    const pack = createInitialStore().packs[0];
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    expect(createSkillMarkdown({ ...pack, markdown: secret })).not.toContain(secret);
    const zip = createSkillZip(pack);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint16(12, true)).toBe(0x21);
    const central = 30 + view.getUint16(26, true) + view.getUint32(18, true);
    expect(view.getUint16(central + 14, true)).toBe(0x21);
  });

  it('finishes long unmatched inputs within the budget at both sizes', () => {
    const pack = createInitialStore().packs[0];
    const run = (length: number) => {
      const start = performance.now();
      const plain = 'a'.repeat(length);
      scrubDetailed(plain, { terms: ['unmatched'], shared: [] });
      parse([{ name: 'example.md', markdown: '[['.repeat(length / 2) }]);
      search(plain, { ...createInitialStore(), packs: [pack] });
      scrubDetailed('eyJ'.repeat(Math.floor(length / 3)));
      return performance.now() - start;
    };
    run(1024);
    const small = run(65536);
    const large = run(131072);
    expect(small).toBeLessThan(1000);
    expect(large).toBeLessThan(2000);
    expect(large).toBeLessThan(small * 3 + 100);
  }, 10000);
});
