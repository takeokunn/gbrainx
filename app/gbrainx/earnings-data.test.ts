import { describe, expect, it } from "vitest";
import { buy, createInitialStore, setTxResult, type Pack, type Store } from "../../packages/core/src/index";
import { getDict } from "../demo/i18n";
import { earningsData, hasSeedData } from "./earnings-data";

const t = getDict("en");
function withSale(result: "solved" | "running"): { store: Store; pack: Pack } {
  const base = createInitialStore();
  const pack: Pack = { ...base.packs[0], id: "mine", title: "Mine", author: "you", nodes: ["page-a"] };
  const store = { ...base, packs: [...base.packs, pack] };
  const bought = buy(store, "mine", "session", "web", "2026-01-01T00:00:00Z", "tx", store.rev, 1);
  if (!bought.ok) throw new Error(bought.code);
  if (result === "running") return { store: bought.store, pack };
  const done = setTxResult(bought.store, "tx", "solved");
  if (!done.ok) throw new Error(done.code);
  return { store: done.store, pack };
}

describe("earningsData", () => {
  it("is the seed baseline with no pack and no sale", () => {
    const data = earningsData(createInitialStore(), t);
    expect(data).toMatchObject({ balance: "$13.36", uses: 86, solveRate: 91, earned30: "$47.88", recentAmount: null, showNoPack: true, highlightToday: false });
    expect(data.activity).toHaveLength(3);
    expect(data.packs.every((pack) => !pack.highlight)).toBe(true);
  });

  it("adds the author's sale, highlights the pack and lists it first", () => {
    const { store } = withSale("solved");
    const data = earningsData(store, t);
    expect(data.balance).toBe("$13.81");
    expect(data.recentAmount).toBe("$0.45");
    expect(data).toMatchObject({ uses: 87, showNoPack: false, highlightToday: true });
    expect(data.packs[0]).toMatchObject({ title: "Mine", uses: 1, solved: 1, earned: "$0.45", highlight: true });
    expect(data.activity[0].description).toContain(t.resOk);
    expect(data.activity[0].pages).toEqual(["page-a"]);
    expect(data.pageMax).toBeGreaterThanOrEqual(41);
  });

  it("shows an unsettled sale as running", () => {
    expect(earningsData(withSale("running").store, t).activity[0].description).toContain(t.resRun);
  });

  it("labels the figures as test data while the store lists seed packs", () => {
    expect(hasSeedData(createInitialStore())).toBe(true);
    expect(hasSeedData({ ...createInitialStore(), packs: [] })).toBe(false);
  });
});
