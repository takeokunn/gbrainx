import { useState } from "react";
import { useSearchParams } from "react-router";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { BuyerScreen, EarningsScreen } from "../gbrainx/market";
import { palette } from "../demo/palette";
import { Header } from "../demo/header";
import { getDict } from "../demo/i18n";
import type { Lang, View } from "../demo/model";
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
  // One way through: the author's upload, then the purchase of the pack just published, then its earnings.
  const [view, setView] = useState<View>("factory");
  const [packId, setPackId] = useState("");
  // The load confirmation is for screen readers only; errors stay visible.
  const quietMessage = app.quiet || app.message === fill(t.loaded, { n: factory.state.pages.length });
  const solved = app.store.ledger.some((tx) => tx.packId === packId && tx.result === "solved");
  const current = view === "earnings" ? 4 : view === "agent" ? (solved ? 3 : 2) : factory.gate === 5 && !factory.blocker ? 1 : 0;
  const startOver = () => { factory.reset(); setPackId(""); setView("factory"); };
  return <div lang={lang} style={{ minHeight: "100vh", background: palette.background, color: palette.navy, fontFamily: '"Inter", "Noto Sans JP", sans-serif' }}>
    <style>{".app-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}"}</style>
    <Header t={getDict(lang)} app={{ view, lang, current, setLang, restart: () => { if (app.reset()) startOver(); }, resetDisabled: !app.ready, undo: app.previous ? app.undo : undefined, undoLabel: t.undo, restartLabel: t.reset }} />
    {app.message && <p role="status" className={quietMessage ? "app-vh" : undefined} style={quietMessage ? undefined : { maxWidth: 1320, margin: "12px auto 0", padding: "0 24px", fontSize: 14, color: palette.muted }}>{app.message}</p>}
    <main style={{ maxWidth: 1320, margin: "0 auto" }}>
      {view === "factory" && <FactoryScreen factory={factory} ready={app.ready} publish={(draft, pages) => { if (app.publish(draft, pages)) { factory.reset(); setPackId(draft.id); setView("agent"); } }} />}
      {view === "agent" && <BuyerScreen lang={lang} app={app} packId={packId} onEarnings={() => setView("earnings")} onStartOver={startOver} />}
      {view === "earnings" && <EarningsScreen store={app.store} lang={lang} onStartOver={startOver} />}
    </main>
  </div>;
}
