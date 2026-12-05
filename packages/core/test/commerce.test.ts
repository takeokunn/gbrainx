import { describe, expect, it } from 'vitest';
import { createInitialStore } from '../src';
import { buy, decideBuy, earnings, hasPurchased, load, recordSearch, setTxResult } from '../src/commerce';

const at = '2026-01-01T00:00:00Z';
function initial() {
  const store = createInitialStore();
  store.packs[0] = { ...store.packs[0], author: 'you' };
  return store;
}

describe('commerce', () => {
  it('records search, buys once, loads, and records the outcome', () => {
    const original = initial();
    const searched = recordSearch(original, 'session', 'retry', at);
    expect(searched.rev).toBe(original.rev + 1);
    expect(searched.sessions[0].calls[0]).toEqual({ tool: 'search', at, summary: 'retry' });
    const id = searched.packs[0].id;
    const first = buy(searched, id, 'session', 'mcp', at, 'tx1', searched.rev, 0.5);
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.code);
    expect(first.rev).toBe(searched.rev + 1);
    expect(first.store.wallet.buyerUsd).toBe(9.5);
    expect(first.tx).toMatchObject({ sessionId: 'session', amountUsd: 0.5, authorUsd: 0.45, feeUsd: 0.05 });
    expect(first.store.sessions[0].calls[1]).toMatchObject({ tool: 'buy', txId: 'tx1' });
    expect(hasPurchased(first.store, id)).toBe(true);
    const retry = buy({ ...first.store, wallet: { ...first.store.wallet, buyerUsd: 0 } }, id, 'other-session', 'mcp', at, 'tx2', searched.rev, 0);
    expect(retry).toMatchObject({ ok: true, alreadyPurchased: true, tx: { id: 'tx1' }, rev: first.rev });
    const loaded = load(first.store, id);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) throw new Error(loaded.code);
    expect(loaded).toEqual({ ok: true, content: first.store.packs[0].summary, pages: first.store.packs[0].pages.map((page) => page.id) });
    expect(load(first.store, id, first.store.packs[0].pages[0].id)).toEqual({ ok: true, content: first.store.packs[0].pages[0].markdown, page: first.store.packs[0].pages[0].id });
    expect(load(first.store, id, 'missing')).toEqual({ ok: false, code: 'page_not_found' });
    expect(first.store.ledger).toHaveLength(1);
    const done = setTxResult(first.store, 'tx1', 'solved', ['page']);
    expect(done.ok).toBe(true);
    if (!done.ok) throw new Error(done.code);
    expect(earnings(done.store)).toMatchObject({ uses: 1, solved: 1, authorUsd: 0.45, feeUsd: 0.05 });
    expect(original.ledger).toEqual([]);
  });

  it('checks revision, transaction uniqueness and purchase authorization', () => {
    const store = initial();
    const id = store.packs[0].id;
    expect(buy(store, id, 'session', 'web', at, 'tx', store.rev + 1, 1)).toEqual({ ok: false, code: 'revision_conflict' });
    expect(decideBuy(store, id, 'session', 0.49)).toEqual({ ok: false, code: 'low_score', needsApproval: true });
    expect(load(store, id)).toEqual({ ok: false, code: 'not_purchased' });
    expect(load(store, id, store.packs[0].pages[0].id)).toEqual({ ok: false, code: 'not_purchased' });
    expect(setTxResult(store, 'missing', 'solved')).toEqual({ ok: false, code: 'tx_not_found' });
    const first = buy(store, id, 'session', 'web', at, 'tx', store.rev, 1);
    if (!first.ok) throw new Error(first.code);
    expect(buy(first.store, first.store.packs[1].id, 'other', 'web', at, 'tx', first.rev, 1)).toEqual({ ok: false, code: 'duplicate_tx_id' });
  });

  it('checks balance before purchase cap and session cap', () => {
    const store = initial();
    const id = store.packs[0].id;
    store.wallet = { buyerUsd: 0, perPurchaseCapUsd: 0, sessionCapUsd: 0 };
    expect(decideBuy(store, id, 'session', 1)).toMatchObject({ code: 'insufficient_balance' });
    store.wallet.buyerUsd = 10;
    expect(decideBuy(store, id, 'session', 1)).toMatchObject({ code: 'over_purchase_cap' });
    store.wallet.perPurchaseCapUsd = 1;
    expect(decideBuy(store, id, 'session', 1)).toMatchObject({ code: 'over_session_cap' });
  });

  it('rejects malformed monetary values when called directly', () => {
    const store = initial();
    const id = store.packs[0].id;
    for (const invalid of [null, NaN, Infinity, -1, 0.001, 0.5000000001]) {
      const broken = { ...store, packs: [{ ...store.packs[0], priceUsd: invalid }, ...store.packs.slice(1)] };
      expect(decideBuy(broken as typeof store, id, 'session', 1)).toMatchObject({ code: 'invalid_amount' });
      expect(buy(broken as typeof store, id, 'session', 'web', at, 'tx', store.rev, 1)).toMatchObject({ code: 'invalid_amount' });
    }
    const broken = { ...store, wallet: { ...store.wallet, perPurchaseCapUsd: undefined } };
    expect(buy(broken as unknown as typeof store, id, 'session', 'web', at, 'tx', store.rev, 1)).toMatchObject({ code: 'invalid_amount' });
  });
});
