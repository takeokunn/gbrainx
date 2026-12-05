import { createInitialStore, type Store } from '../../core/src/index';

export const STORAGE_KEY = 'gbrainx:v1';

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function strings(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function amount(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function oneOf(value: unknown, choices: string[]): boolean {
  return typeof value === 'string' && choices.includes(value);
}

function validPage(value: unknown): boolean {
  return record(value) && typeof value.id === 'string' && typeof value.title === 'string' &&
    typeof value.markdown === 'string' && strings(value.links) &&
    oneOf(value.class, ['expertise', 'personal', 'customer', 'secret']) && typeof value.keep === 'boolean';
}

function validPack(value: unknown): boolean {
  return record(value) && typeof value.id === 'string' && typeof value.title === 'string' &&
    typeof value.version === 'string' && typeof value.domain === 'string' && strings(value.errorSignatures) &&
    strings(value.nodes) && typeof value.markdown === 'string' && Array.isArray(value.scrubbed) &&
    value.scrubbed.every((item) => record(item) && typeof item.kind === 'string' &&
      typeof item.count === 'number' && Number.isInteger(item.count) && item.count >= 0) &&
    record(value.eval) && typeof value.eval.without === 'string' && typeof value.eval.with === 'string' &&
    value.eval.recorded === true && amount(value.priceUsd) && oneOf(value.author, ['you', 'seed']) &&
    typeof value.createdAt === 'string';
}

function validTx(value: unknown): boolean {
  return record(value) && typeof value.id === 'string' && typeof value.packId === 'string' &&
    typeof value.at === 'string' && amount(value.amountUsd) && amount(value.authorUsd) && amount(value.feeUsd) &&
    oneOf(value.via, ['web', 'mcp']) && oneOf(value.result, ['running', 'solved', 'unsolved']) && strings(value.pagesUsed);
}

function validSession(value: unknown): boolean {
  return record(value) && typeof value.id === 'string' && typeof value.startedAt === 'string' &&
    amount(value.spentUsd) && Array.isArray(value.calls) && value.calls.every((call) =>
      record(call) && oneOf(call.tool, ['search', 'buy', 'load']) &&
      typeof call.at === 'string' && typeof call.summary === 'string');
}

function decodeStore(value: string): Store {
  const parsed: unknown = JSON.parse(value);
  if (!record(parsed) || parsed.version !== 1 || !record(parsed.brain) ||
      !Array.isArray(parsed.brain.pages) || !parsed.brain.pages.every(validPage) ||
      !Array.isArray(parsed.packs) || !parsed.packs.every(validPack) || !record(parsed.wallet) ||
      !amount(parsed.wallet.buyerUsd) || !amount(parsed.wallet.perPurchaseCapUsd) ||
      !amount(parsed.wallet.sessionCapUsd) || !Array.isArray(parsed.ledger) || !parsed.ledger.every(validTx) ||
      !Array.isArray(parsed.sessions) || !parsed.sessions.every(validSession)) throw new Error('Invalid stored data');
  return parsed as Store;
}

export function readStore(storage: Storage): Store {
  const value = storage.getItem(STORAGE_KEY);
  return value === null ? createInitialStore() : decodeStore(value);
}

export function saveStore(storage: Storage, store: Store): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function subscribeStore(target: Window, callback: (store: Store) => void, onError: (error: unknown) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    let store: Store;
    try {
      if (event.storageArea !== target.localStorage) return;
      store = readStore(target.localStorage);
    } catch (error) {
      onError(error);
      return;
    }
    callback(store);
  };
  target.addEventListener('storage', onStorage);
  return () => target.removeEventListener('storage', onStorage);
}

export async function detectMode(): Promise<'browser' | 'local'> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      fetch('http://127.0.0.1:4747/api/health', { signal: controller.signal }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('Health check timed out')); }, 500); }),
    ]);
    if (!response.ok) return 'browser';
    const payload: unknown = await Promise.race([
      response.json(),
      new Promise<never>((_, reject) => { controller.signal.addEventListener('abort', () => reject(new Error('Health check timed out')), { once: true }); }),
    ]);
    return payload !== null && typeof payload === 'object' && 'ok' in payload && payload.ok === true ? 'local' : 'browser';
  } catch {
    return 'browser';
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export function calculateEarnings(store: Store) {
  const ownIds = new Set(store.packs.filter((pack) => pack.author === 'you').map((pack) => pack.id));
  const transactions = store.ledger.filter((tx) => ownIds.has(tx.packId));
  const earnedCents = transactions.reduce((sum, tx) => sum + Math.round(tx.authorUsd * 100), 0);
  const dailyUses30d = [1, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 4, 1, 2, 3, 5, 3, 4, 6, 2, 6, 3, 4, 4, 5, 7, 4, 4];
  dailyUses30d[dailyUses30d.length - 1] += transactions.length;
  const recentUses = [
    ...transactions.map((tx) => ({ amountUsd: tx.authorUsd, solved: tx.result === 'solved', pages: tx.pagesUsed })),
    { amountUsd: 0.45, solved: true, pages: ['stripe-webhook-signature', 'raw-body-parsing'] },
    { amountUsd: 0.72, solved: true, pages: ['pg-add-column-safely'] },
    { amountUsd: 0.45, solved: false, pages: ['stripe-webhook-signature'] },
  ];
  const pageUses: Record<string, number> = { 'stripe-webhook-signature': 41, 'pg-add-column-safely': 27, 'raw-body-parsing': 22, 'stripe-idempotency': 0, 'webhook-dedupe': 0 };
  for (const tx of transactions) for (const page of tx.pagesUsed) pageUses[page] = (pageUses[page] ?? 0) + 1;
  return {
    balanceUsd: (1336 + earnedCents) / 100,
    earned30dUsd: (4788 + earnedCents) / 100,
    uses30d: 86 + transactions.length,
    solved30d: 78 + transactions.filter((tx) => tx.result === 'solved').length,
    dailyUses30d,
    recentUses,
    pageUses,
  };
}
