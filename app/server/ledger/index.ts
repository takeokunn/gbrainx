import {
  AGENT_START_BALANCE_USD,
  CREATOR_SHARE,
  PER_PURCHASE_LIMIT_USD,
  PER_SESSION_LIMIT_USD,
  PRICE_USD,
  type Transaction,
  type Wallet,
} from "../types";

export interface LedgerStore {
  wallets(): Wallet[];
  transactions(): Transaction[];
  append(transaction: Transaction): void;
  reset(): void;
}

const initialWallets = (): Wallet[] => [
  { id: "agent-demo", balanceUsd: AGENT_START_BALANCE_USD, budget: { perPurchaseUsd: PER_PURCHASE_LIMIT_USD, perSessionUsd: PER_SESSION_LIMIT_USD } },
  { id: "creator-demo", balanceUsd: 0 },
  { id: "platform", balanceUsd: 0 },
];

export class MemoryLedgerStore implements LedgerStore {
  private readonly initial: Wallet[];
  private entries: Transaction[] = [];

  constructor(wallets: Wallet[] = initialWallets()) {
    this.initial = structuredClone(wallets);
  }

  wallets(): Wallet[] {
    return structuredClone(this.initial);
  }

  transactions(): Transaction[] {
    return structuredClone(this.entries);
  }

  append(transaction: Transaction): void {
    this.entries.push(structuredClone(transaction));
  }

  reset(): void {
    this.entries = [];
  }
}

type BuyInput = { packId: string; sessionId: string; priceUsd?: number; buyer?: string; creator?: string };
type BuyResult =
  | { ok: true; transaction: Transaction; balanceUsd: number; alreadyPurchased: boolean }
  | { ok: false; reason: "per_purchase_limit" | "per_session_limit" | "insufficient_balance" | "invalid_price" };

const cents = (usd: number) => Math.round(usd * 100);

export class Ledger {
  constructor(private readonly store: LedgerStore = new MemoryLedgerStore()) {}

  transactions(): Transaction[] {
    return this.store.transactions();
  }

  wallet(id: string): Wallet | undefined {
    const wallet = this.store.wallets().find((item) => item.id === id);
    if (!wallet) return undefined;
    let balance = cents(wallet.balanceUsd);
    for (const entry of this.store.transactions()) {
      if (entry.buyer === id) balance -= cents(entry.amountUsd);
      if (entry.creator === id) balance += cents(entry.creatorUsd);
      if (id === "platform") balance += cents(entry.platformUsd);
    }
    return { ...wallet, balanceUsd: balance / 100 };
  }

  hasPurchase(packId: string, sessionId: string, buyer = "agent-demo"): boolean {
    return this.store.transactions().some((entry) => entry.packId === packId && entry.sessionId === sessionId && entry.buyer === buyer);
  }

  buy(input: BuyInput): BuyResult {
    const { packId, sessionId, priceUsd = PRICE_USD, buyer = "agent-demo", creator = "creator-demo" } = input;
    const wallet = this.wallet(buyer);
    const entries = this.store.transactions();
    const existing = entries.find((entry) => entry.packId === packId && entry.sessionId === sessionId && entry.buyer === buyer);
    if (existing && wallet) return { ok: true, transaction: existing, balanceUsd: wallet.balanceUsd, alreadyPurchased: true };
    if (!Number.isFinite(priceUsd) || priceUsd < 0 || !Number.isSafeInteger(cents(priceUsd)) || Math.abs(priceUsd * 100 - cents(priceUsd)) > 1e-8) return { ok: false, reason: "invalid_price" };
    const amount = cents(priceUsd);
    if (amount > cents(Math.min(wallet?.budget?.perPurchaseUsd ?? PER_PURCHASE_LIMIT_USD, PER_PURCHASE_LIMIT_USD))) return { ok: false, reason: "per_purchase_limit" };
    const spent = entries.filter((entry) => entry.sessionId === sessionId && entry.buyer === buyer).reduce((sum, entry) => sum + cents(entry.amountUsd), 0);
    if (spent + amount > cents(Math.min(wallet?.budget?.perSessionUsd ?? PER_SESSION_LIMIT_USD, PER_SESSION_LIMIT_USD))) return { ok: false, reason: "per_session_limit" };
    if (!wallet || cents(wallet.balanceUsd) < amount) return { ok: false, reason: "insufficient_balance" };
    const creatorAmount = Math.round(amount * CREATOR_SHARE);
    const transaction: Transaction = {
      id: crypto.randomUUID(), packId, buyer, creator, amountUsd: amount / 100,
      creatorUsd: creatorAmount / 100, platformUsd: (amount - creatorAmount) / 100,
      sessionId, at: new Date().toISOString(),
    };
    this.store.append(transaction);
    return { ok: true, transaction, balanceUsd: (cents(wallet.balanceUsd) - amount) / 100, alreadyPurchased: false };
  }

  reset(): void {
    this.store.reset();
  }
}
