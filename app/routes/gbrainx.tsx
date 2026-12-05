import { useState } from "react";
import { useSearchParams } from "react-router";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { EarningsScreen, MarketScreen } from "../gbrainx/market";
import { palette } from "../demo/palette";
import { Header } from "../demo/header";
import { getDict } from "../demo/i18n";
import type { Lang } from "../demo/model";
import { getLang } from "../root-i18n";
import { fill, getT } from "../gbrainx/i18n";
import { useStore } from "../gbrainx/use-store";

export function meta() { return [{ title: "GBrainX" }]; }

export default function Gbrainx() {
  const [params, setParams] = useSearchParams();
  // The language lives in the URL so that the root layout keeps <html lang> in step with the UI.
  const lang = getLang(params.toString());
  const t = getT(lang);
  const app = useStore(lang);
  const setLang = (next: Lang) => setParams((previous) => { const search = new URLSearchParams(previous); if (next === "ja") search.set("lang", "ja"); else search.delete("lang"); return search; }, { replace: true });
  const factory = useFactory(app.setMessage, lang, app.store.packs.map((pack) => pack.id));
  const [view, setView] = useState<"factory" | "agent" | "earnings">("factory");
  const [earnSeen, setEarnSeen] = useState(false);
  // The load confirmation is for screen readers only; errors and purchase results stay visible.
  const quietMessage = app.message === fill(t.loaded, { n: factory.state.pages.length });
  const published = app.store.packs.some((pack) => pack.author === "you");
  const solved = app.store.ledger.some((tx) => tx.result === "solved");
  const current = earnSeen ? 4 : solved ? 3 : published ? 2 : factory.gate === 5 && !factory.blocker ? 1 : 0;
  return <div lang={lang} style={{ minHeight: "100vh", background: palette.background, color: palette.navy, fontFamily: '"Inter", "Noto Sans JP", sans-serif' }}>
    <Header t={getDict(lang)} app={{ view, lang, current, setLang, setView: (next) => { setView(next); if (next === "earnings" && app.store.ledger.length > 0) setEarnSeen(true); }, restart: () => { if (app.reset()) { factory.reset(); setView("factory"); setEarnSeen(false); } }, resetDisabled: !app.ready, undo: app.previous ? app.undo : undefined, undoLabel: t.undo, restartLabel: t.reset }} />
    {app.message && <p role="status" className={quietMessage ? "app-vh" : undefined} style={quietMessage ? undefined : { maxWidth: 1320, margin: "12px auto 0", padding: "0 24px", fontSize: 14, color: palette.muted }}>{app.message}</p>}
    <main>
    <div role="tabpanel" id="panel-factory" aria-labelledby="tab-factory" hidden={view !== "factory"} style={{ maxWidth: 1320, margin: "0 auto" }}><FactoryScreen factory={factory} ready={app.ready} publish={(draft, pages) => { if (app.publish(draft, pages)) { factory.reset(); setView("agent"); } }} /></div>
    <div role="tabpanel" id="panel-agent" aria-labelledby="tab-agent" hidden={view !== "agent"} style={{ maxWidth: 1320, margin: "0 auto" }}><MarketScreen lang={lang} query={app.query} setQuery={app.setQuery} searched={app.searched} search={() => app.setSearched(true)} results={app.results} store={app.store} ready={app.ready} sessionId={app.sessionId} buy={app.buy} download={app.download} markResult={app.markResult} /></div>
    <div role="tabpanel" id="panel-earnings" aria-labelledby="tab-earnings" hidden={view !== "earnings"} style={{ maxWidth: 1320, margin: "0 auto" }}><EarningsScreen store={app.store} lang={lang} /></div>
    </main>
  </div>;
}
