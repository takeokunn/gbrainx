import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyParagraphs, createInitialStore, createPack, parse, passesPruning, search, type DistilledPack } from '../src';

describe('double-charge seed', () => {
  const ids = ['stripe-idempotency', 'webhook-dedupe', 'payment-retries'];
  const signatures = ['double charge', 'charged twice', 'idempotency', 'orderKey', 'stripe double charge retry idempotency key duplicate payment'];
  it('is produced from the three sample pages through pruning, distillation, scrubbing and static evaluation', () => {
    const pages = parse(ids.map((id) => ({ name: `${id}.md`, markdown: readFileSync(new URL(`../../../samples/brain/${id}.md`, import.meta.url), 'utf8') })));
    expect(passesPruning(classifyParagraphs(pages))).toBe(true);
    const testCode = readFileSync(new URL('../../../samples/acme-checkout/checkout-check.mjs', import.meta.url), 'utf8');
    const testNames = [...testCode.matchAll(/test\("([^"]+)"/g)].map((match) => match[1]);
    expect(testNames).toHaveLength(3);
    const fields: DistilledPack['fields'] = {
      symptom: [{ text: 'Retries can produce a duplicate charge.', sourceId: 'payment-retries#2' }],
      cause: [{ text: 'A new key on each attempt creates separate operations.', sourceId: 'payment-retries#2' }],
      fix: [{ text: 'Import orderKey from ./pay-client.mjs and pass orderKey(order) as the orderKey option to payClient.charge.', sourceId: 'stripe-idempotency#2' }],
      avoid: [{ text: 'Do not generate a new key for retries.', sourceId: 'payment-retries#2' }],
      verify: [{ text: 'Deduplicate webhook deliveries using the event ID after successful processing.', sourceId: 'webhook-dedupe#2' }],
    };
    const expected = createPack(pages, {
      title: 'Stripe Double-Charge Prevention', version: 'v1', domain: 'payments', errorSignatures: signatures,
      eval: { without: 'Not recorded', with: 'Not recorded', recorded: true }, createdAt: '2026-01-01T00:00:00.000Z', author: 'seed',
      staticEvaluation: { distilled: { fields, errorSignatures: signatures, sourceIds: [], nodes: [] }, testNames, testCode: [testCode], keywords: ['orderKey', 'event ID'] },
    });
    const actual = createInitialStore().packs.find((pack) => pack.id === 'stripe-double-charge-prevention');
    expect(actual).toEqual(expected);
    expect(actual?.pages.map(({ id }) => id).sort()).toEqual([...ids].sort());
    expect(actual?.markdown).toContain('orderKey(order)');
    expect(actual?.markdown).toContain('webhook event ID');
  });

  it.each(signatures)('finds the seed with a purchasable score for %s', (query) => {
    const hit = search(query, createInitialStore()).find(({ id }) => id === 'stripe-double-charge-prevention');
    expect(hit?.score).toBeGreaterThanOrEqual(0.5);
  });
});
