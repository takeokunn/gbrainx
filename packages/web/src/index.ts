import { createInitialStore, earnings, parseStore, serializeStore, STORE_KEY, type Store } from '../../core/src/index';

export const STORAGE_KEY = STORE_KEY;

export type StoreReadResult = { store: Store; recovered: boolean };

export function readStore(storage: Storage): StoreReadResult {
  const value = storage.getItem(STORAGE_KEY);
  if (value === null) return { store: createInitialStore(), recovered: false };
  try {
    return { store: parseStore(value), recovered: false };
  } catch {
    let index = 1;
    while (storage.getItem(`${STORAGE_KEY}:backup:${index}`) !== null) index++;
    storage.setItem(`${STORAGE_KEY}:backup:${index}`, value);
    const store = createInitialStore();
    if (storage.getItem(STORAGE_KEY) !== value) throw new Error('Store changed during recovery');
    storage.setItem(STORAGE_KEY, serializeStore(store));
    return { store, recovered: true };
  }
}

export function saveStore(storage: Storage, store: Store, expectedRev?: number): void {
  if (expectedRev !== undefined) {
    const current = storage.getItem(STORAGE_KEY);
    const rev = current === null ? 0 : parseStore(current).rev;
    if (rev !== expectedRev) throw new Error('Store revision conflict');
  }
  storage.setItem(STORAGE_KEY, serializeStore(store));
}

export function subscribeStore(target: Window, callback: (result: StoreReadResult) => void, onError: (error: unknown) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    let result: StoreReadResult;
    try {
      if (event.storageArea !== target.localStorage) return;
      result = readStore(target.localStorage);
    } catch (error) {
      onError(error);
      return;
    }
    callback(result);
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
  const totals = earnings(store);
  const earnedCents = Math.round(totals.authorUsd * 100);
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
    uses30d: 86 + totals.uses,
    solved30d: 78 + totals.solved,
    dailyUses30d,
    recentUses,
    pageUses,
  };
}
