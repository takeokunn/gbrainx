import { describe, expect, it } from 'vitest';
import { createInitialStore, createPack, parse, search } from '../src';

const pages = parse([{ name: 'guide.md', markdown: '# Guide\n\n[[notes]]' }, { name: 'notes.md', markdown: '# Notes\n\n[[guide]]' }]);
const errorSignatures = ['payment failed', 'retry failed', 'duplicate payment'];
const fields = Object.fromEntries(['symptom', 'cause', 'fix', 'avoid', 'verify'].map((field) => [field, [{ text: `Details for ${field}`, sourceId: 'guide#1' }]])) as import('../src').DistilledPack['fields'];
const staticEvaluation = { distilled: { fields, errorSignatures, sourceIds: ['guide#1'], nodes: [] }, testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'] };
const input = { title: '決済手順', version: 'v1', domain: 'demo', errorSignatures, eval: { without: 'fail', with: 'pass', recorded: true as const }, createdAt: '2026-01-01', staticEvaluation };

describe('pack input and multilingual search', () => {
  it('uses a stable title hash and allocates another id when supplied existing ids', () => {
    const first = createPack(pages, input);
    expect(first.id).toMatch(/^pack-[a-z0-9]+$/);
    expect(createPack(pages, input).id).toBe(first.id);
    expect(createPack(pages, { ...input, existingIds: [first.id] }).id).toBe(`${first.id}-2`);
    expect(createPack(pages, { ...input, title: '別の手順' }).id).not.toBe(first.id);
    expect(createPack(pages, { ...input, title: 'Payment guide' }).id).toBe('payment-guide');
  });

  it('rejects malformed evaluation and author values', () => {
    const extraEvaluation = { ...input.eval, extra: 'data' };
    expect(() => createPack(pages, { ...input, eval: extraEvaluation })).toThrow('Invalid evaluation');
    expect(() => createPack(pages, { ...input, eval: { ...input.eval, recorded: false } as never })).toThrow('Invalid evaluation');
    expect(() => createPack(pages, { ...input, author: 'unknown' as never })).toThrow('Invalid author');
    expect(() => createPack(pages, { ...input, priceUsd: null as never })).toThrow('Invalid price');
  });

  it('matches overlapping Japanese bigrams', () => {
    const pack = { ...createInitialStore().packs[0], title: '決済失敗の復旧', nodes: [], errorSignatures: [] };
    const store = { ...createInitialStore(), packs: [pack] };
    expect(search('決済失敗', store)[0]?.id).toBe(pack.id);
    expect(search('画像変換', store)).toEqual([]);
  });

  it.each([
    'double charge payment retry idempotency',
    'stripe charged twice on retry',
    'idempotency key retry duplicate payment',
  ])('ranks the relevant pack above the purchase threshold for %s', (query) => {
    const hits = search(query, createInitialStore());
    expect(hits[0]?.id).toBe('stripe-double-charge-prevention');
    expect(hits[0].score).toBeGreaterThanOrEqual(0.5);
  });

  it.each(['postgres migration', 'postgres migration payment', 'stripe postgres migration', 'postgres migration payment retry'])('does not auto-purchase the unrelated pack for %s', (query) => {
    const hit = search(query, createInitialStore()).find(({ id }) => id === 'stripe-double-charge-prevention');
    expect(hit?.score ?? 0).toBeLessThan(0.5);
  });

  it.each(['postgres migration on stripe payment', 'add column on stripe payment table', 'retry on stripe'])('does not promote unrelated terms for %s', (query) => {
    const hit = search(query, createInitialStore()).find(({ id }) => id === 'stripe-double-charge-prevention');
    expect(hit?.score ?? 0).toBeLessThan(0.5);
  });

  it('ranks webhook signature errors above double-charge prevention for webhook symptoms', () => {
    const hits = search('stripe webhook payment', createInitialStore());
    expect(hits[0]?.id).toBe('stripe-webhook-signature-errors');
  });

  it('returns only public metadata and marks purchases across sessions', () => {
    const store = createInitialStore();
    const pack = { ...store.packs[0], markdown: 'PRIVATE BODY', summary: 'PRIVATE SUMMARY', pages: [{ id: 'one', markdown: 'PRIVATE PAGE' }] };
    store.packs = [pack];
    const before = search('webhook signature verification failed', store);
    expect(before).toHaveLength(1);
    expect(before[0]).toEqual({ id: pack.id, title: pack.title, description: pack.domain, priceUsd: pack.priceUsd, score: 1, owned: false });
    expect(JSON.stringify(before)).not.toMatch(/PRIVATE|markdown|summary|pages/);
    store.ledger = [{ id: 'tx', packId: pack.id, sessionId: 'previous-session', at: 'date', amountUsd: 0.5, authorUsd: 0.45, feeUsd: 0.05, via: 'mcp', result: 'running', pagesUsed: [] }];
    expect(search('webhook signature verification failed', store)[0].owned).toBe(true);
  });

  it('does not classify dates, UUIDs, and plain long numbers as phone numbers', () => {
    const pages = parse([
      { name: 'date.md', markdown: '2026-12-05' },
      { name: 'uuid.md', markdown: 'aaaaaaaa-1234-4567-8901-123456789012' },
      { name: 'number.md', markdown: '123456789012' },
      { name: 'phone.md', markdown: 'Call +1 555 123 4567' },
    ]);
    expect(pages.map((item) => item.class)).toEqual(['expertise', 'expertise', 'expertise', 'customer']);
  });

  it('handles long digit and punctuation runs within the time budget', () => {
    const start = performance.now();
    parse([{ name: 'digits.md', markdown: '1'.repeat(65536) }, { name: 'punctuation.md', markdown: '.'.repeat(65536) }]);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
