import { useEffect, useState } from "react";
import { createInitialStore, createSkillZip, hasPurchased, purchase, search, type SearchResult, type Store } from "../../packages/core/src/index";
import { detectMode, readStore, saveStore, subscribeStore } from "../../packages/web/src/index";
import { FactoryScreen, useFactory } from "../gbrainx/factory";
import { EarningsScreen, MarketScreen } from "../gbrainx/market";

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
    try { setPrevious(store); persist(createInitialStore()); factory.reset(); setMessage("初期状態に戻しました。"); } catch { setMessage("保存に失敗しました。"); }
  }
  const results = searched ? search(query, store) : [];

  return <main style={{ maxWidth: 900, margin: "auto", padding: "2rem", lineHeight: 1.6 }}>
    <header><h1>GBrainX</h1><p>{mode === "local" ? "ローカルサーバーを検出しました。データはこのブラウザに保存されます。" : "ブラウザ版"}</p><button type="button" onClick={reset} disabled={!ready}>初期状態に戻す</button>{previous && <button type="button" onClick={() => { try { persist(previous); setPrevious(null); } catch { setMessage("保存に失敗しました。"); } }}>元に戻す</button>}</header>
    {message && <p role="status">{message}</p>}
    <FactoryScreen factory={factory} ready={ready} publish={publish} />
    <MarketScreen query={query} setQuery={setQuery} searched={searched} search={() => setSearched(true)} results={results} ready={ready} sessionId={sessionId} buy={buy} download={download} />
    <EarningsScreen store={store} />
  </main>;
}
