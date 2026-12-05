import { describe, expect, it } from "vitest";
import { Ledger, MemoryLedgerStore } from "./index";

function ledger() {
  return new Ledger(new MemoryLedgerStore());
}

describe("ledger", () => {
  it("charges once for the same pack and session, and splits the payment", () => {
    const book = ledger();
    const first = book.buy({ packId: "pack", sessionId: "session" });
    const second = book.buy({ packId: "pack", sessionId: "session" });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) throw new Error("purchase failed");
    expect(first.alreadyPurchased).toBe(false);
    expect(second.alreadyPurchased).toBe(true);
    expect(second.transaction.id).toBe(first.transaction.id);
    expect(book.transactions()).toHaveLength(1);
    expect(first.transaction).toMatchObject({ packId: "pack", sessionId: "session", amountUsd: 0.5, creatorUsd: 0.45, platformUsd: 0.05 });
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(9.5);
    expect(book.wallet("creator-demo")?.balanceUsd).toBe(0.45);
    expect(book.wallet("platform")?.balanceUsd).toBe(0.05);
    expect(book.hasPurchase("pack", "session")).toBe(true);
    expect(book.hasPurchase("pack", "another-session")).toBe(false);
  });

  it("rejects purchases over the per-purchase limit without changing the ledger", () => {
    const book = ledger();
    expect(book.buy({ packId: "pack", sessionId: "session", priceUsd: 1.01 })).toMatchObject({ ok: false, reason: "per_purchase_limit" });
    expect(book.transactions()).toHaveLength(0);
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(10);
  });

  it("allows a purchase exactly at the per-purchase limit", () => {
    const book = ledger();
    const result = book.buy({ packId: "pack", sessionId: "session", priceUsd: 1 });
    expect(result).toMatchObject({ ok: true, balanceUsd: 9, alreadyPurchased: false, transaction: { amountUsd: 1 } });
    expect(book.transactions()).toHaveLength(1);
  });

  it("allows a purchase equal to the remaining balance", () => {
    const book = new Ledger(new MemoryLedgerStore([
      { id: "agent-demo", balanceUsd: 0.5 },
      { id: "creator-demo", balanceUsd: 0 },
      { id: "platform", balanceUsd: 0 },
    ]));
    expect(book.buy({ packId: "pack", sessionId: "session" })).toMatchObject({ ok: true, balanceUsd: 0, alreadyPurchased: false });
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(0);
    expect(book.transactions()).toHaveLength(1);
  });

  it("records a free purchase without changing balances and does not record it twice", () => {
    const book = ledger();
    const first = book.buy({ packId: "free", sessionId: "session", priceUsd: 0 });
    const second = book.buy({ packId: "free", sessionId: "session", priceUsd: 0 });
    expect(first).toMatchObject({ ok: true, balanceUsd: 10, alreadyPurchased: false, transaction: { amountUsd: 0, creatorUsd: 0, platformUsd: 0 } });
    expect(second).toMatchObject({ ok: true, balanceUsd: 10, alreadyPurchased: true });
    expect(book.transactions()).toHaveLength(1);
    expect(book.wallet("creator-demo")?.balanceUsd).toBe(0);
    expect(book.wallet("platform")?.balanceUsd).toBe(0);
  });

  it("allows exactly the session limit and rejects the next pack", () => {
    const book = ledger();
    for (let i = 0; i < 6; i++) {
      expect(book.buy({ packId: `pack-${i}`, sessionId: "session" }).ok).toBe(true);
    }
    expect(book.buy({ packId: "extra", sessionId: "session" })).toMatchObject({ ok: false, reason: "per_session_limit" });
    expect(book.transactions()).toHaveLength(6);
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(7);
    expect(book.buy({ packId: "extra", sessionId: "other" }).ok).toBe(true);
  });

  it("rejects an insufficient balance without recording or distributing a payment", () => {
    const book = new Ledger(new MemoryLedgerStore([
      { id: "agent-demo", balanceUsd: 0.49, budget: { perPurchaseUsd: 1, perSessionUsd: 3 } },
      { id: "creator-demo", balanceUsd: 0 },
      { id: "platform", balanceUsd: 0 },
    ]));
    expect(book.buy({ packId: "pack", sessionId: "session" })).toMatchObject({ ok: false, reason: "insufficient_balance" });
    expect(book.transactions()).toHaveLength(0);
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(0.49);
    expect(book.wallet("creator-demo")?.balanceUsd).toBe(0);
    expect(book.wallet("platform")?.balanceUsd).toBe(0);
  });

  it("clears purchases and restores initial wallets on reset", () => {
    const book = ledger();
    book.buy({ packId: "pack", sessionId: "session" });
    book.reset();
    expect(book.transactions()).toHaveLength(0);
    expect(book.hasPurchase("pack", "session")).toBe(false);
    expect(book.wallet("agent-demo")?.balanceUsd).toBe(10);
    expect(book.wallet("creator-demo")?.balanceUsd).toBe(0);
    expect(book.wallet("platform")?.balanceUsd).toBe(0);
  });
});
