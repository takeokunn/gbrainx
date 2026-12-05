import { useEffect, useMemo, useRef, useState } from "react";
import { search, type Store } from "../../packages/core/src/index";
import { AgentView } from "../demo/agent-view";
import { EarningsView } from "../demo/earnings-view";
import { getDict } from "../demo/i18n";
import { AGENT_TIMELINE_MS, initialState, type DemoView, type TerminalPhase } from "../demo/model";
import { palette } from "../demo/palette";
import { earningsData, hasSeedData } from "./earnings-data";
import { getT, type Lang } from "./i18n";
import { buyerTerminalData } from "./terminal";
import type { useStore } from "./use-store";

// The search has already run when the buyer step opens; the buy phases then play at /demo's own spacing, starting at the click.
const SEARCHED: TerminalPhase = 2;
const BUY_STEPS = ([3, 4, 5, 6] as const).map((phase) => ({ phase, at: AGENT_TIMELINE_MS[phase - 1] - AGENT_TIMELINE_MS[2] }));

type Store$ = ReturnType<typeof useStore>;
const noop = () => {};

const secondary = { display: "inline-flex", alignItems: "center", gap: 8, border: `1.5px solid ${palette.navy}`, borderRadius: 999, padding: "0 26px", minHeight: 50, cursor: "pointer", fontSize: 15, fontWeight: 700, background: palette.white, color: palette.navy } as const;

export function BuyerScreen({ lang, app, packId, onEarnings, onStartOver }: { lang: Lang; app: Store$; packId: string; onEarnings: () => void; onStartOver: () => void }) {
  const t = getT(lang);
  const dt = getDict(lang);
  const pack = app.store.packs.find((item) => item.id === packId);
  const query = pack?.errorSignatures[0] ?? pack?.title ?? "";
  // The pack is chosen by id: a same-named listing with a lower match must never be bought instead.
  const result = useMemo(() => search(query, app.store).find((item) => item.id === packId), [query, app.store, packId]);
  const [phase, setPhase] = useState<TerminalPhase>(SEARCHED);
  const [imported, setImported] = useState(false);
  const [budgetBefore] = useState(app.store.wallet.buyerUsd);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const latest = useRef(app);
  latest.current = app;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!pack) return null;
  const buying = phase > SEARCHED && phase < 6;
  function buy() {
    if (!result || phase !== SEARCHED) return;
    const txId = app.buy(result);
    if (!txId) return;
    for (const step of BUY_STEPS) {
      const advance = () => {
        setPhase(step.phase);
        if (step.phase === 6) latest.current.markResult(txId, "solved");
      };
      if (step.at === 0) advance(); else timers.current.push(setTimeout(advance, step.at));
    }
  }
  function importBrain() {
    if (app.download(packId, "brain").ok) setImported(true);
  }
  const view: DemoView = {
    state: { ...initialState(lang), view: "agent", published: true, tPhase: phase, imported },
    t: dt,
    actions: { setLang: noop, setView: (next) => { if (next === "earnings") onEarnings(); }, restart: noop, upload: noop, reviewParagraph: noop, toggleKeep: noop, compile: noop, publish: noop, play: noop, importPack: importBrain, resetAgent: onStartOver },
  };
  const data = buyerTerminalData(t, dt, { pack, query, score: result?.score ?? null, phase, imported, budgetBefore, budgetAfter: phase >= 3 ? app.store.wallet.buyerUsd : budgetBefore - pack.priceUsd });
  return <AgentView view={view} data={data} slots={{
    primary: { label: buying ? t.buying : t.buy, disabled: buying || !result || !app.ready || !app.sessionId, hidden: phase === 6, onClick: buy },
    extra: <button type="button" onClick={() => app.download(packId, "skill")} style={secondary}>{t.exportSkill}</button>,
    resetLabel: t.startOver,
  }} />;
}

export function EarningsScreen({ store, lang, onStartOver }: { store: Store; lang: Lang; onStartOver: () => void }) {
  const dt = getDict(lang);
  return <EarningsView t={dt} onGoFactory={onStartOver} startOver={{ label: getT(lang).startOver, onClick: onStartOver }} data={earningsData(store, dt)} showTestData={hasSeedData(store)} />;
}
