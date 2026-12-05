import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialStore, purchase } from '../../core/src/index';
import { calculateEarnings, detectMode, readStore, saveStore, STORAGE_KEY, subscribeStore } from '../src/index';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, value); },
  };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('browser store', () => {
  it('persists the full store under the versioned key and rejects invalid data', () => {
    const storage = memoryStorage();
    const initial = readStore(storage).store;
    initial.wallet.buyerUsd = 7.5;
    saveStore(storage, initial);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual(initial);
    expect(readStore(storage)).toEqual({ store: initial, recovered: false });
    storage.setItem(STORAGE_KEY, '{');
    expect(readStore(storage)).toEqual({ store: createInitialStore(), recovered: true });
    expect(storage.getItem(`${STORAGE_KEY}:backup:1`)).toBe('{');
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 2 }));
    expect(readStore(storage).recovered).toBe(true);
    expect(storage.getItem(`${STORAGE_KEY}:backup:2`)).toBe(JSON.stringify({ version: 2 }));
  });

  it('rejects malformed nested store elements before use', () => {
    const storage = memoryStorage();
    const initial = createInitialStore();
    const invalidStores = [
      { ...initial, brain: { pages: [{ id: 'page' }] } },
      { ...initial, packs: [{ ...initial.packs[0], nodes: null }] },
      { ...initial, packs: [{ ...initial.packs[0], eval: { recorded: true } }] },
      { ...initial, ledger: [{ packId: 'pack' }] },
      { ...initial, sessions: [{ id: 'session', startedAt: '', spentUsd: 0, calls: [{}] }] },
      { ...initial, wallet: { ...initial.wallet, buyerUsd: -1 } },
    ];
    for (const invalid of invalidStores) {
      storage.setItem(STORAGE_KEY, JSON.stringify(invalid));
      expect(readStore(storage).recovered).toBe(true);
    }
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it('does not overwrite an unreadable store when its backup fails', () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, 'old data');
    const setItem = storage.setItem;
    storage.setItem = (key, value) => {
      if (key.startsWith(`${STORAGE_KEY}:backup:`)) throw new Error('quota');
      setItem(key, value);
    };
    expect(() => readStore(storage)).toThrow('quota');
    expect(storage.getItem(STORAGE_KEY)).toBe('old data');
  });

  it('does not overwrite a store changed while the backup is written', () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, 'old data');
    const setItem = storage.setItem;
    const updated = createInitialStore();
    updated.rev = 2;
    storage.setItem = (key, value) => {
      setItem(key, value);
      if (key.startsWith(`${STORAGE_KEY}:backup:`)) setItem(STORAGE_KEY, JSON.stringify(updated));
    };
    expect(() => readStore(storage)).toThrow('Store changed during recovery');
    expect(storage.getItem(`${STORAGE_KEY}:backup:1`)).toBe('old data');
    expect(readStore(storage)).toEqual({ store: updated, recovered: false });
  });

  it('backs up a legacy store and enforces the core byte limit', () => {
    const storage = memoryStorage();
    const { rev: _rev, ...legacy } = createInitialStore();
    const raw = JSON.stringify(legacy);
    storage.setItem(STORAGE_KEY, raw);
    expect(readStore(storage).recovered).toBe(true);
    expect(storage.getItem(`${STORAGE_KEY}:backup:1`)).toBe(raw);
    const oversized = JSON.stringify({ text: 'あ'.repeat(1_400_000) });
    storage.setItem(STORAGE_KEY, oversized);
    expect(readStore(storage).recovered).toBe(true);
    expect(storage.getItem(`${STORAGE_KEY}:backup:2`)).toBe(oversized);
  });

  it('rejects stale revision writes and invalid serialized stores', () => {
    const storage = memoryStorage();
    const initial = createInitialStore();
    saveStore(storage, initial, 0);
    const next = { ...initial, rev: 1 };
    saveStore(storage, next, 0);
    expect(() => saveStore(storage, initial, 0)).toThrow('Store revision conflict');
    expect(readStore(storage).store).toEqual(next);
    expect(() => saveStore(storage, { ...next, rev: -1 })).toThrow();
    expect(readStore(storage).store).toEqual(next);
  });

  it('refreshes on the matching storage event and unsubscribes', () => {
    const storage = memoryStorage();
    const events = new EventTarget();
    const target = Object.assign(events, { localStorage: storage }) as unknown as Window;
    const callback = vi.fn();
    const onError = vi.fn();
    const unsubscribe = subscribeStore(target, callback, onError);
    const store = createInitialStore();
    store.wallet.buyerUsd = 8;
    saveStore(storage, store);
    const send = (key: string) => events.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea: storage }));
    send('another-key');
    expect(callback).not.toHaveBeenCalled();
    send(STORAGE_KEY);
    expect(callback).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledWith({ store, recovered: false });
    storage.setItem(STORAGE_KEY, '{');
    send(STORAGE_KEY);
    expect(onError).not.toHaveBeenCalled();
    expect(callback).toHaveBeenLastCalledWith({ store: createInitialStore(), recovered: true });
    saveStore(storage, store);
    send(STORAGE_KEY);
    expect(callback).toHaveBeenCalledTimes(3);
    unsubscribe();
    send(STORAGE_KEY);
    expect(callback).toHaveBeenCalledTimes(3);
  });
});

describe('mode detection', () => {
  it('selects local only on a successful health response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, version: 1 }) }));
    await expect(detectMode()).resolves.toBe('local');
    expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:4747/api/health', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: false }) }));
    await expect(detectMode()).resolves.toBe('browser');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(detectMode()).resolves.toBe('browser');
  });

  it('returns browser after 500 ms even if fetch or its body never settles', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));
    const pending = detectMode();
    await vi.advanceTimersByTimeAsync(500);
    await expect(pending).resolves.toBe('browser');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => new Promise(() => {}) }));
    const body = detectMode();
    await vi.advanceTimersByTimeAsync(500);
    await expect(body).resolves.toBe('browser');
  });
});

it('adds only own transactions to seed earnings and usage', () => {
  const store = createInitialStore();
  const seed = store.packs[0];
  store.packs.push({ ...seed, id: 'own-pack', author: 'you' });
  const own = purchase(store, 'own-pack', 'session', 'web', '2026-01-01', 'own-tx');
  if (!own.ok) throw new Error(own.reason);
  const other = purchase(own.store, seed.id, 'session', 'web', '2026-01-01', 'seed-tx');
  if (!other.ok) throw new Error(other.reason);
  own.tx.result = 'solved';
  own.tx.pagesUsed = ['page-one'];
  const earnings = calculateEarnings(other.store);
  expect(earnings.balanceUsd).toBe(13.81);
  expect(earnings.earned30dUsd).toBe(48.33);
  expect(earnings.uses30d).toBe(87);
  expect(earnings.solved30d).toBe(79);
  expect(earnings.dailyUses30d.at(-1)).toBe(5);
  expect(earnings.recentUses[0]).toEqual({ amountUsd: 0.45, solved: true, pages: ['page-one'] });
  expect(earnings.pageUses['page-one']).toBe(1);
});
