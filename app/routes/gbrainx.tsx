import { useState } from "react";
import { useSearchParams } from "react-router";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { EarningsScreen, MarketScreen } from "../gbrainx/market";
import { palette } from "../demo/palette";
import { Header } from "../demo/header";
import { getDict } from "../demo/i18n";
import type { Lang } from "../demo/model";
import { useStore } from "../gbrainx/use-store";

export function meta() { return [{ title: "GBrainX" }]; }

export default function Gbrainx() {
  const app = useStore();
  const [params] = useSearchParams();
  const [lang, setLang] = useState<Lang>(() => params.get("lang") === "en" ? "en" : "ja");
  const factory = useFactory(app.setMessage, lang, app.store.packs.map((pack) => pack.id));
  const [view, setView] = useState<"factory" | "agent" | "earnings">("factory");
  const [earnSeen, setEarnSeen] = useState(false);
  const published = app.store.packs.some((pack) => pack.author === "you");
  const solved = app.store.ledger.some((tx) => tx.result === "solved");
  const current = earnSeen ? 4 : solved ? 3 : published ? 2 : factory.state.draft ? 1 : 0;
  return <main style={{ minHeight: "100vh", background: palette.background, color: palette.navy, lineHeight: 1.6 }}>
    <Header t={getDict(lang)} app={{ view, lang, current, setLang, setView: (next) => { setView(next); if (next === "earnings" && app.store.ledger.length > 0) setEarnSeen(true); }, restart: () => { if (app.reset()) { factory.reset(); setView("factory"); setEarnSeen(false); } }, resetDisabled: !app.ready, undo: app.previous ? app.undo : undefined }} />
    {app.message && <p role="status">{app.message}</p>}
    <div role="tabpanel" id="panel-factory" aria-labelledby="tab-factory" hidden={view !== "factory"} style={{ maxWidth: 1320, margin: "0 auto" }}><FactoryScreen factory={factory} ready={app.ready} publish={() => app.publish(factory.state.draft, factory.state.pages)} /></div>
    <div role="tabpanel" id="panel-agent" aria-labelledby="tab-agent" hidden={view !== "agent"} style={{ maxWidth: 1320, margin: "0 auto" }}><MarketScreen query={app.query} setQuery={app.setQuery} searched={app.searched} search={() => app.setSearched(true)} results={app.results} store={app.store} ready={app.ready} sessionId={app.sessionId} buy={app.buy} download={app.download} markResult={app.markResult} /></div>
    <div role="tabpanel" id="panel-earnings" aria-labelledby="tab-earnings" hidden={view !== "earnings"} style={{ maxWidth: 1320, margin: "0 auto" }}><EarningsScreen store={app.store} /></div>
  </main>;
}
