import type { Pack, Session, Store, Tx } from './index';

export type CommerceCode = 'pack_not_found' | 'invalid_amount' | 'insufficient_balance' | 'over_purchase_cap' | 'over_session_cap' | 'low_score' | 'not_purchased' | 'tx_not_found' | 'duplicate_tx_id' | 'revision_conflict';
export type CommerceFailure = { ok: false; code: CommerceCode; needsApproval?: true };
export type BuyResult = { ok: true; store: Store; tx: Tx; rev: number; alreadyPurchased: boolean } | CommerceFailure;

function amount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100)) && Math.round(value * 100) / 100 === value;
}
function sessionFor(store: Store, id: string, at: string): Session {
  return store.sessions.find((session) => session.id === id) ?? { id, startedAt: at, spentUsd: 0, calls: [] };
}
function putSession(store: Store, session: Session): Session[] {
  const index = store.sessions.findIndex((item) => item.id === session.id);
  return index < 0 ? [...store.sessions, session] : store.sessions.map((item, i) => i === index ? session : item);
}

export function recordSearch(store: Store, sessionId: string, query: string, at: string): Store {
  const session = sessionFor(store, sessionId, at);
  const updated: Session = { ...session, calls: [...session.calls, { tool: 'search', at, summary: query }] };
  return { ...store, rev: store.rev + 1, sessions: putSession(store, updated) };
}

export function hasPurchased(store: Store, packId: string, sessionId: string): boolean {
  return store.ledger.some((tx) => tx.packId === packId && tx.sessionId === sessionId);
}

export function decideBuy(store: Store, packId: string, sessionId: string, score: number): { ok: true } | CommerceFailure {
  const pack = store.packs.find((item) => item.id === packId);
  if (!pack) return { ok: false, code: 'pack_not_found' };
  if (hasPurchased(store, packId, sessionId)) return { ok: true };
  const spent = store.sessions.find((item) => item.id === sessionId)?.spentUsd ?? 0;
  if (![pack.priceUsd, store.wallet.buyerUsd, store.wallet.perPurchaseCapUsd, store.wallet.sessionCapUsd, spent].every(amount)) return { ok: false, code: 'invalid_amount' };
  const price = Math.round(pack.priceUsd * 100);
  if (price > Math.round(store.wallet.buyerUsd * 100)) return { ok: false, code: 'insufficient_balance', needsApproval: true };
  if (price > Math.round(store.wallet.perPurchaseCapUsd * 100)) return { ok: false, code: 'over_purchase_cap', needsApproval: true };
  if (price + Math.round(spent * 100) > Math.round(store.wallet.sessionCapUsd * 100)) return { ok: false, code: 'over_session_cap', needsApproval: true };
  if (!Number.isFinite(score) || score < 0.5 || score > 1) return { ok: false, code: 'low_score', needsApproval: true };
  return { ok: true };
}

export function buy(store: Store, packId: string, sessionId: string, via: 'web' | 'mcp', at: string, txId: string, expectedRev: number, score: number): BuyResult {
  const existing = store.ledger.find((tx) => tx.packId === packId && tx.sessionId === sessionId);
  if (existing) return { ok: true, store, tx: existing, rev: store.rev, alreadyPurchased: true };
  if (store.rev !== expectedRev) return { ok: false, code: 'revision_conflict' };
  const decision = decideBuy(store, packId, sessionId, score);
  if (!decision.ok) return decision;
  if (store.ledger.some((tx) => tx.id === txId)) return { ok: false, code: 'duplicate_tx_id' };
  const pack = store.packs.find((item) => item.id === packId)!;
  const session = sessionFor(store, sessionId, at);
  const price = Math.round(pack.priceUsd * 100);
  const author = Math.round(price * 0.9);
  const tx: Tx = { id: txId, packId, sessionId, at, amountUsd: price / 100, authorUsd: author / 100, feeUsd: (price - author) / 100, via, result: 'running', pagesUsed: [] };
  const updated: Session = { ...session, spentUsd: (Math.round(session.spentUsd * 100) + price) / 100, calls: [...session.calls, { tool: 'buy', at, summary: packId, txId }] };
  const next: Store = { ...store, rev: store.rev + 1, wallet: { ...store.wallet, buyerUsd: (Math.round(store.wallet.buyerUsd * 100) - price) / 100 }, ledger: [...store.ledger, tx], sessions: putSession(store, updated) };
  return { ok: true, store: next, tx, rev: next.rev, alreadyPurchased: false };
}

export function load(store: Store, packId: string, sessionId: string, at: string): { ok: true; store: Store; pack: Pack; tx: Tx } | CommerceFailure {
  const pack = store.packs.find((item) => item.id === packId);
  if (!pack) return { ok: false, code: 'pack_not_found' };
  const tx = store.ledger.find((item) => item.packId === packId && item.sessionId === sessionId);
  if (!tx) return { ok: false, code: 'not_purchased' };
  const session = sessionFor(store, sessionId, at);
  const updated: Session = { ...session, calls: [...session.calls, { tool: 'load', at, summary: packId, txId: tx.id }] };
  return { ok: true, store: { ...store, rev: store.rev + 1, sessions: putSession(store, updated) }, pack, tx };
}

export function setTxResult(store: Store, txId: string, result: Tx['result'], pagesUsed: string[] = []): { ok: true; store: Store; tx: Tx } | CommerceFailure {
  const current = store.ledger.find((tx) => tx.id === txId);
  if (!current) return { ok: false, code: 'tx_not_found' };
  const tx = { ...current, result, pagesUsed: [...pagesUsed] };
  return { ok: true, store: { ...store, rev: store.rev + 1, ledger: store.ledger.map((item) => item.id === txId ? tx : item) }, tx };
}

export function earnings(store: Store): { uses: number; solved: number; authorUsd: number; feeUsd: number; byPack: { packId: string; uses: number; solved: number; authorUsd: number }[] } {
  const packs = new Map(store.packs.filter((pack) => pack.author === 'you').map((pack) => [pack.id, { packId: pack.id, uses: 0, solved: 0, authorUsd: 0 }]));
  let authorCents = 0, feeCents = 0, solved = 0, uses = 0;
  for (const tx of store.ledger) {
    const item = packs.get(tx.packId);
    if (!item) continue;
    uses++; item.uses++;
    if (tx.result === 'solved') { solved++; item.solved++; }
    authorCents += Math.round(tx.authorUsd * 100); feeCents += Math.round(tx.feeUsd * 100);
    item.authorUsd = (Math.round(item.authorUsd * 100) + Math.round(tx.authorUsd * 100)) / 100;
  }
  return { uses, solved, authorUsd: authorCents / 100, feeUsd: feeCents / 100, byPack: [...packs.values()] };
}
