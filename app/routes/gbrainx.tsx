import { useEffect, useState } from "react";
import { createInitialStore, createSkillZip, hasPurchased, purchase, search, type SearchResult, type Store } from "../../packages/core/src/index";
import { detectMode, readStore, saveStore, subscribeStore } from "../../packages/web/src/index";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { EarningsScreen, MarketScreen } from "../gbrainx/market";
import { palette } from "../demo/palette";

export function meta() { return [{ title: "GBrainX" }]; }

export default function Gbrainx() {
  const [store, setStore] = useState<Store>(() => createInitialStore());
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"browser" | "local">("browser");
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState("");
  const [previous, setPrevious] = useState<Store | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [view, setView] = useState<"factory" | "agent" | "earnings">("factory");
  const [earnSeen, setEarnSeen] = useState(false);
  const factory = useFactory(setMessage);

  useEffect(() => {
    setSessionId(crypto.randomUUID());
    try { setStore(readStore(window.localStorage)); setReady(true); } catch { setMessage("保存データを読み込めませんでした。保存は停止しています。"); }
    void detectMode().then(setMode);
    return subscribeStore(window, (next) => { setStore(next); setReady(true); }, () => { setReady(false); setMessage("保存データを読み込めませんでした。保存は停止しています。"); });
  }, []);

  function persist(next: Store) {
    if (!ready) throw new Error("Store is unavailable");
    saveStore(window.localStorage, next);
    setStore(next);
  }
  function publish() {
    const { draft, pages } = factory.state;
    if (!draft) return;
    if (store.packs.some((pack) => pack.id === draft.id)) { setMessage("同じ ID のパックが既にあります。別のパック名を指定してください。"); return; }
    try {
      persist({ ...store, brain: { pages }, packs: [...store.packs, draft] });
      setMessage("パックを出品しました。");
    } catch { setMessage("保存に失敗しました。"); }
  }
  function buy(pack: SearchResult) {
    const at = new Date().toISOString();
    const result = purchase(store, pack.id, sessionId, "web", at, crypto.randomUUID());
    if (!result.ok) { setMessage(result.reason); return; }
    try { persist(result.store); setMessage(`${pack.title} を購入しました。`); } catch { setMessage("購入を保存できませんでした。"); }
  }
  function download(result: SearchResult) {
    const pack = store.packs.find((item) => item.id === result.id);
    if (!pack || !hasPurchased(store, result.id)) { setMessage("スキルを書き出すには購入が必要です。"); return; }
    try {
      const bytes = Uint8Array.from(createSkillZip(pack));
      const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/zip" }));
      const link = document.createElement("a"); link.href = url; link.download = `${pack.id}.zip`; link.click(); URL.revokeObjectURL(url);
    } catch (error) { setMessage(error instanceof Error ? error.message : "書き出しに失敗しました。"); }
  }
  function reset() {
    try { setPrevious(store); persist(createInitialStore()); factory.reset(); setView("factory"); setEarnSeen(false); setMessage("初期状態に戻しました。"); } catch { setMessage("保存に失敗しました。"); }
  }
  const results = searched ? search(query, store) : [];
  const published = store.packs.some((pack) => pack.author === "you");
  const solved = store.ledger.some((tx) => tx.result === "solved");
  const current = earnSeen ? 4 : solved ? 3 : published ? 2 : factory.state.draft ? 1 : 0;
  const tabs = [["factory", "ファクトリー"], ["agent", "Claude Code"], ["earnings", "収益"]] as const;
  const info = view === "factory"
    ? factory.state.unconfirmed ? "要確認の段落を判断してください。" : factory.state.stage === 0 ? "GBrain を読み込んでください。" : factory.state.draft ? "パックを出品できます。" : "分類と各ゲートの結果を確認してください。"
    : view === "agent" ? "Expert brain を検索し、購入して読み込めます。" : "利用と収益を確認できます。";

  return <main style={{ minHeight: "100vh", background: palette.background, color: palette.navy, lineHeight: 1.6 }}>
    <header style={{ background: palette.navy, color: palette.white, padding: "12px 24px", display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <strong>GbrainX</strong><span>{mode === "local" ? "ローカル版" : "ブラウザ版"}</span>
      <div role="tablist" aria-label="画面" style={{ display: "flex", padding: 4, background: palette.navyRaised, borderRadius: 999 }}>
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={view === id} onClick={() => { setView(id); if (id === "earnings" && store.ledger.length > 0) setEarnSeen(true); }} style={{ border: 0, borderRadius: 999, padding: "7px 16px", minHeight: 36, cursor: "pointer", background: view === id ? palette.white : "transparent", color: view === id ? palette.navy : palette.textOnNavy }}>{label}</button>)}
      </div>
      <div style={{ flex: "1 1 auto" }} />
      <div role="img" aria-label="進行状況" style={{ display: "flex", gap: 6 }}>{["コンパイル", "出品", "解決", "収益"].map((label, index) => <span key={label} title={label} style={{ width: index === current ? 24 : 6, height: 6, borderRadius: 999, background: index < current ? palette.mint : index === current ? palette.white : palette.navyBorder }} />)}</div>
      <button type="button" onClick={reset} disabled={!ready}>初期状態に戻す</button>{previous && <button type="button" onClick={() => { try { persist(previous); setPrevious(null); } catch { setMessage("保存に失敗しました。"); } }}>元に戻す</button>}
    </header>
    <div aria-live="polite" style={{ background: "#EAF1FA", padding: "12px 24px", color: palette.navy }}><strong>{tabs.find(([id]) => id === view)?.[1]}</strong> · {info}</div>
    {message && <p role="status">{message}</p>}
    <div role="tabpanel" id="panel-factory" aria-labelledby="tab-factory" hidden={view !== "factory"}><FactoryScreen factory={factory} ready={ready} publish={publish} /></div>
    <div role="tabpanel" id="panel-agent" aria-labelledby="tab-agent" hidden={view !== "agent"}><MarketScreen query={query} setQuery={setQuery} searched={searched} search={() => setSearched(true)} results={results} ready={ready} sessionId={sessionId} buy={buy} download={download} /></div>
    <div role="tabpanel" id="panel-earnings" aria-labelledby="tab-earnings" hidden={view !== "earnings"}><EarningsScreen store={store} /></div>
  </main>;
}
