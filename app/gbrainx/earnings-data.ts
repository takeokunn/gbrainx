import { calculateEarnings } from "../../packages/web/src/index";
import type { Store } from "../../packages/core/src/index";
import type { EarningsData } from "../demo/earnings-view";
import type { Dict } from "../demo/i18n";

const usd = (value: number) => `$${value.toFixed(2)}`;
const MAX_PACK_ROWS = 20;
const MAX_ACTIVITY = 6;
const MAX_PAGES = 6;

// The figures /demo shows for its fixed scenario, computed from the store: the baseline seed numbers plus the author's own sales.
export function earningsData(store: Store, t: Dict): EarningsData {
  const earnings = calculateEarnings(store);
  const own = store.packs.filter((pack) => pack.author === "you");
  const ownIds = new Set(own.map((pack) => pack.id));
  const sales = store.ledger.filter((tx) => ownIds.has(tx.packId));
  const rows = [...own, ...store.packs.filter((pack) => pack.author !== "you")].slice(0, MAX_PACK_ROWS).map((pack) => {
    const mine = pack.author === "you";
    const tx = sales.filter((item) => item.packId === pack.id);
    return {
      title: pack.title, meta: `${pack.version} · ${pack.domain}`, price: usd(pack.priceUsd),
      uses: mine ? tx.length : "—", solved: mine ? tx.filter((item) => item.result === "solved").length : "—",
      eval: "—", earned: mine ? usd(tx.reduce((sum, item) => sum + item.authorUsd, 0)) : "—",
      status: t.statusLive, highlight: mine,
    };
  });
  const result = (value: string) => value === "solved" ? t.resOk : value === "unsolved" ? t.resNg : t.resRun;
  const activity = [
    ...sales.slice().reverse().slice(0, MAX_ACTIVITY).map((tx) => {
      const pack = store.packs.find((item) => item.id === tx.packId)!;
      return { description: [pack.title, pack.domain, result(tx.result), `+${usd(tx.authorUsd)}`].join(" · "), pages: tx.pagesUsed.length ? tx.pagesUsed : pack.nodes };
    }),
    ...earnings.recentUses.slice(sales.length).map((use, index) => ({
      description: [...t.seedActs[index], use.solved ? t.resOk : t.resNg, usd(use.amountUsd)].join(" · "),
      pages: use.pages,
    })),
  ].slice(0, MAX_ACTIVITY);
  const pages = Object.entries(earnings.pageUses).sort((a, b) => b[1] - a[1]).slice(0, MAX_PAGES).map(([name, count]) => ({ name, count }));
  return {
    balance: usd(earnings.balanceUsd),
    recentAmount: sales.length ? usd(sales[sales.length - 1].authorUsd) : null,
    uses: earnings.uses30d,
    solveRate: Math.round(earnings.solved30d / earnings.uses30d * 100),
    earned30: usd(earnings.earned30dUsd),
    dailyUses: earnings.dailyUses30d,
    dailyMax: Math.max(8, ...earnings.dailyUses30d),
    highlightToday: sales.length > 0,
    showNoPack: own.length === 0,
    packs: rows,
    activity,
    pages,
    pageMax: Math.max(41, ...pages.map((page) => page.count)),
  };
}

// The baseline numbers and the three older uses come from the seed, so the figures are labelled test data as long as the store lists seed packs.
export const hasSeedData = (store: Store) => store.packs.some((pack) => pack.author === "seed");
