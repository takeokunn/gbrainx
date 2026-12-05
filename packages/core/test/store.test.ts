import { describe, expect, it } from 'vitest';
import { createInitialStore } from '../src';
import { parseStore, serializeStore, STORE_KEY, STORE_MAX_BYTES, validateStore } from '../src/store';

function validStore() {
  return { ...createInitialStore(), rev: 0, sessions: [{ id: 'session', startedAt: 'today', spentUsd: 0, calls: [] }] };
}

describe('store boundary', () => {
  it('round trips valid state and exposes its storage key', () => {
    const store = validStore();
    expect(STORE_KEY).toBe('gbrainx:v1');
    expect(validateStore(store)).toBe(true);
    expect(parseStore(serializeStore(store))).toEqual(store);
  });

  it('round trips purchased pages', () => {
    const base = validStore();
    const store = { ...base, brain: { pages: [{ id: 'purchased-page', title: 'Purchased', markdown: 'Knowledge', links: [], class: 'purchased' as const, keep: false }] } };
    expect(validateStore(store)).toBe(true);
    expect(parseStore(serializeStore(store))).toEqual(store);
  });

  it('rejects missing collections and fields instead of accepting unsafe defaults', () => {
    const base = validStore();
    for (const invalid of [
      { ...base, ledger: undefined }, { ...base, sessions: undefined },
      { ...base, sessions: [{ ...base.sessions[0], calls: undefined }] },
      { ...base, wallet: { buyerUsd: 10, sessionCapUsd: 3 } },
      { ...base, rev: undefined },
    ]) {
      expect(validateStore(invalid)).toBe(false);
      expect(() => parseStore(JSON.stringify(invalid))).toThrow();
    }
  });

  it('validates the summary limit and every stored pack page', () => {
    const base = validStore();
    const pack = base.packs[0];
    const withPack = (changes: object) => ({ ...base, packs: [{ ...pack, ...changes }] });
    expect(validateStore(withPack({ summary: 'a'.repeat(2000), pages: [{ id: 'page', markdown: 'content' }] }))).toBe(true);
    for (const changes of [
      { summary: undefined }, { summary: 'a'.repeat(2001) }, { pages: undefined },
      { pages: [null] }, { pages: [{ id: 3, markdown: 'content' }] }, { pages: [{ id: 'page', markdown: null }] },
    ]) expect(validateStore(withPack(changes))).toBe(false);
  });

  it('rejects invalid monetary values in every monetary field', () => {
    for (const amount of [null, -1, 0.001, 1e-10, NaN, Infinity]) {
      const base = validStore();
      const variants = [
        { ...base, wallet: { ...base.wallet, buyerUsd: amount } },
        { ...base, wallet: { ...base.wallet, perPurchaseCapUsd: amount } },
        { ...base, wallet: { ...base.wallet, sessionCapUsd: amount } },
        { ...base, packs: [{ ...base.packs[0], priceUsd: amount }] },
        { ...base, sessions: [{ ...base.sessions[0], spentUsd: amount }] },
        { ...base, ledger: [{ id: 'tx', packId: 'pack', sessionId: 'session', at: 'today', amountUsd: amount, authorUsd: 0, feeUsd: 0, via: 'web', result: 'running', pagesUsed: [] }] },
      ];
      for (const invalid of variants) expect(validateStore(invalid)).toBe(false);
    }
    expect(validateStore({ ...validStore(), wallet: { buyerUsd: 0.29, perPurchaseCapUsd: 0, sessionCapUsd: 1.01 } })).toBe(true);
  });

  it('rejects duplicate pack and transaction IDs and incomplete purchase calls', () => {
    const base = validStore();
    const tx = { id: 'tx', packId: 'pack', sessionId: 'session', at: 'today', amountUsd: 1, authorUsd: 0.9, feeUsd: 0.1, via: 'web', result: 'running', pagesUsed: [] };
    expect(validateStore({ ...base, packs: [base.packs[0], base.packs[0]] })).toBe(false);
    expect(validateStore({ ...base, ledger: [tx, tx] })).toBe(false);
    expect(validateStore({ ...base, sessions: [base.sessions[0], { ...base.sessions[0], spentUsd: 0.5 }] })).toBe(false);
    expect(validateStore({ ...base, ledger: [{ ...tx, sessionId: undefined }] })).toBe(false);
    expect(validateStore({ ...base, sessions: [{ ...base.sessions[0], calls: [{ tool: 'buy', at: 'today', summary: 'pack' }] }] })).toBe(false);
    expect(validateStore({ ...base, sessions: [{ ...base.sessions[0], calls: [{ tool: 'buy', at: 'today', summary: 'pack', txId: 'tx' }] }] })).toBe(true);
  });

  it('enforces the four MiB limit in UTF-8 bytes on both paths', () => {
    const base = validStore();
    const plain = serializeStore(base);
    const slack = STORE_MAX_BYTES - new TextEncoder().encode(plain).length;
    const exact = { ...base, packs: [{ ...base.packs[0], markdown: base.packs[0].markdown + 'a'.repeat(slack) }, ...base.packs.slice(1)] };
    expect(new TextEncoder().encode(serializeStore(exact)).length).toBe(STORE_MAX_BYTES);
    expect(parseStore(serializeStore(exact))).toEqual(exact);
    const over = { ...exact, packs: [{ ...exact.packs[0], markdown: exact.packs[0].markdown + 'é' }, ...exact.packs.slice(1)] };
    expect(() => serializeStore(over)).toThrow();
    expect(() => parseStore(JSON.stringify(over))).toThrow();
    expect(() => parseStore('{')).toThrow();
  });
});
