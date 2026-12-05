import { chipViews, gateViews, keptCount, resultView } from "./factory/compute";
import { EARNINGS, MEMORY_PAGES, PACK, type DemoView } from "./model";
import type { FactoryData } from "./factory-view";
import type { EarningsData } from "./earnings-view";
import { fmt } from "./i18n";

export function demoFactoryData(view: DemoView): FactoryData {
  return {
    pack: PACK,
    chips: chipViews(view.state, MEMORY_PAGES),
    gates: gateViews(view.state, view.t, MEMORY_PAGES),
    keptLabel: fmt(view.t.kept, { n: keptCount(view.state.keep, MEMORY_PAGES) }),
    packLift: view.t.packLift,
    packScrub: view.t.packScrub,
    scrubMeta: view.t.scrubMeta,
    distilled: view.t.dist,
    evalStages: view.t.evalStages,
    scrubLayers: view.t.scrubLayers,
    results: resultView(view.state.fPhase),
  };
}

export function demoEarningsData(view: DemoView): EarningsData {
  const { state, t } = view;
  const paid = state.tPhase >= 3;
  const solved = state.tPhase >= 6;
  const uses = paid ? EARNINGS.uses30d.after : EARNINGS.uses30d.before;
  const resolved = solved ? EARNINGS.solved30d.after : EARNINGS.solved30d.before;
  const activity = EARNINGS.recentUses.map((use, i) => ({
    description: [...t.seedActs[i], use.solved ? t.resOk : t.resNg, use.amount].join(" · "),
    pages: use.pages,
  }));
  if (paid) activity.unshift({
    description: [t.actWhat, t.actArea, t.justNow, solved ? t.resOk : t.resRun, `+${PACK.authorShare}`].join(" · "),
    pages: ["stripe-idempotency", "webhook-dedupe"],
  });
  return {
    balance: paid ? EARNINGS.balance.after : EARNINGS.balance.before,
    recentAmount: paid ? PACK.authorShare : null,
    uses,
    solveRate: Math.round(resolved / uses * 100),
    earned30: paid ? EARNINGS.earned30d.after : EARNINGS.earned30d.before,
    dailyUses: EARNINGS.dailyUses30d.map((n, i) => n + (paid && i === 29 ? 1 : 0)),
    dailyMax: 8,
    highlightToday: paid,
    showNoPack: !state.published,
    packs: EARNINGS.packs.flatMap((pack, i) => i === 0 && !state.published ? [] : [{
      title: pack.title, meta: t.seedMeta[i], price: pack.price,
      uses: i === 0 && paid ? 1 : pack.uses, solved: i === 0 && solved ? 1 : pack.solved,
      eval: "3/3", earned: i === 0 && paid ? PACK.authorShare : pack.earned,
      status: t.statusLive, highlight: i === 0,
    }]),
    activity,
    pages: EARNINGS.pageUses.map(([name, n]) => ({
      name: String(name), count: Number(n) + (solved && (name === "stripe-idempotency" || name === "webhook-dedupe") ? 1 : 0),
    })),
    pageMax: 41,
  };
}
