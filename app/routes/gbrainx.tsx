import { useState } from "react";
import { useSearchParams } from "react-router";
import { getLang } from "../root-i18n";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { EarningsScreen, MarketScreen } from "../gbrainx/market";
import { palette } from "../demo/palette";
import { useStore } from "../gbrainx/use-store";

export function meta() { return [{ title: "GBrainX" }]; }

export default function Gbrainx() {
  const app = useStore();
  const [params] = useSearchParams();
  const factory = useFactory(app.setMessage, getLang(params.toString()));
  const [view, setView] = useState<"factory" | "agent" | "earnings">("factory");
  const [earnSeen, setEarnSeen] = useState(false);
  const published = app.store.packs.some((pack) => pack.author === "you");
  const solved = app.store.ledger.some((tx) => tx.result === "solved");
  const current = earnSeen ? 4 : solved ? 3 : published ? 2 : factory.state.draft ? 1 : 0;
  const tabs = [["factory", "ファクトリー"], ["agent", "Claude Code"], ["earnings", "収益"]] as const;
  const info = view === "factory"
    ? factory.state.unconfirmed ? "要確認の段落を判断してください。" : factory.state.stage === 0 ? "GBrain を読み込んでください。" : factory.state.draft ? "パックを出品できます。" : "分類と各ゲートの結果を確認してください。"
    : view === "agent" ? "Expert brain を検索し、購入して読み込めます。" : "利用と収益を確認できます。";

  return <main style={{ minHeight: "100vh", background: palette.background, color: palette.navy, lineHeight: 1.6 }}>
    <header style={{ background: palette.navy, color: palette.white, padding: "12px 24px", display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <strong>GbrainX</strong><span>{app.mode === "local" ? "ローカル版" : "ブラウザ版"}</span>
      <div role="tablist" aria-label="画面" style={{ display: "flex", padding: 4, background: palette.navyRaised, borderRadius: 999 }}>
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={view === id} onClick={() => { setView(id); if (id === "earnings" && app.store.ledger.length > 0) setEarnSeen(true); }} style={{ border: 0, borderRadius: 999, padding: "7px 16px", minHeight: 36, cursor: "pointer", background: view === id ? palette.white : "transparent", color: view === id ? palette.navy : palette.textOnNavy }}>{label}</button>)}
      </div>
      <div style={{ flex: "1 1 auto" }} />
      <div role="img" aria-label="進行状況" style={{ display: "flex", gap: 6 }}>{["コンパイル", "出品", "解決", "収益"].map((label, index) => <span key={label} title={label} style={{ width: index === current ? 24 : 6, height: 6, borderRadius: 999, background: index < current ? palette.mint : index === current ? palette.white : palette.navyBorder }} />)}</div>
      <button type="button" onClick={() => { if (app.reset()) { factory.reset(); setView("factory"); setEarnSeen(false); } }} disabled={!app.ready}>初期状態に戻す</button>{app.previous && <button type="button" onClick={app.undo}>元に戻す</button>}
    </header>
    <div aria-live="polite" style={{ background: "#EAF1FA", padding: "12px 24px", color: palette.navy }}><strong>{tabs.find(([id]) => id === view)?.[1]}</strong> · {info}</div>
    {app.message && <p role="status">{app.message}</p>}
    <div role="tabpanel" id="panel-factory" aria-labelledby="tab-factory" hidden={view !== "factory"}><FactoryScreen factory={factory} ready={app.ready} publish={() => app.publish(factory.state.draft, factory.state.pages)} /></div>
    <div role="tabpanel" id="panel-agent" aria-labelledby="tab-agent" hidden={view !== "agent"}><MarketScreen query={app.query} setQuery={app.setQuery} searched={app.searched} search={() => app.setSearched(true)} results={app.results} store={app.store} ready={app.ready} sessionId={app.sessionId} buy={app.buy} download={app.download} markResult={app.markResult} /></div>
    <div role="tabpanel" id="panel-earnings" aria-labelledby="tab-earnings" hidden={view !== "earnings"}><EarningsScreen store={app.store} /></div>
  </main>;
}
