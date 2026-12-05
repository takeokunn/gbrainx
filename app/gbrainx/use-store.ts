import { useEffect, useState } from "react";
import { buy as buyPack, createInitialStore, createSkillZip, decideBuy, hasPurchased, load, search, setTxResult, type Pack, type Page, type SearchResult, type Store } from "../../packages/core/src/index";
import { detectMode, readStore, saveStore, subscribeStore } from "../../packages/web/src/index";
import { createImportZip } from "../../packages/web/src/import-zip";

export function useStore() {
  const [store, setStore] = useState<Store>(() => createInitialStore());
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"browser" | "local">("browser");
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState("");
  const [previous, setPrevious] = useState<Store | null>(null);
  const [sessionId, setSessionId] = useState("");

  useEffect(() => {
    setSessionId(crypto.randomUUID());
    try {
      const result = readStore(window.localStorage);
      setStore(result.store); setReady(true);
      if (result.recovered) setMessage("以前の保存データを退避し、初期状態から始めました。");
    } catch { setMessage("保存データを読み込めませんでした。保存は停止しています。"); }
    void detectMode().then(setMode);
    return subscribeStore(window, (next) => {
      setStore(next.store); setReady(true);
      if (next.recovered) setMessage("以前の保存データを退避し、初期状態から始めました。");
    }, () => { setReady(false); setMessage("保存データを読み込めませんでした。保存は停止しています。"); });
  }, []);

  function persist(next: Store) {
    if (!ready) throw new Error("Store is unavailable");
    saveStore(window.localStorage, next, store.rev);
    setStore(next);
  }
  function publish(draft: Pack | null, pages: Page[]) {
    if (!draft) return;
    if (store.packs.some((pack) => pack.id === draft.id)) { setMessage("同じ ID のパックが既にあります。別のパック名を指定してください。"); return; }
    try {
      persist({ ...store, rev: store.rev + 1, brain: { pages }, packs: [...store.packs, draft] });
      setMessage("パックを出品しました。");
    } catch { setMessage("保存に失敗しました。"); }
  }
  function buy(result: SearchResult) {
    const decision = decideBuy(store, result.id, sessionId, result.score);
    if (!decision.ok) { setMessage(`購入できませんでした: ${decision.code}`); return; }
    const bought = buyPack(store, result.id, sessionId, "web", new Date().toISOString(), crypto.randomUUID(), store.rev, result.score);
    if (!bought.ok) { setMessage(`購入できませんでした: ${bought.code}`); return; }
    try {
      if (!bought.alreadyPurchased) persist(bought.store);
      setMessage(bought.alreadyPurchased ? `${result.title} は購入済みです。` : `${result.title} を購入しました。`);
    } catch { setMessage("購入を保存できませんでした。再読み込みしてください。"); }
  }
  function download(packId: string, kind: "skill" | "brain") {
    const tx = store.ledger.find((item) => item.packId === packId);
    const pack = store.packs.find((item) => item.id === packId);
    if (!tx || !pack || !hasPurchased(store, packId)) {
      const reason = "書き出すには購入が必要です。";
      setMessage(reason); return { ok: false as const, reason };
    }
    try {
      const loaded = load(store, packId);
      if (!loaded.ok) {
        const reason = `パックを読み込めませんでした: ${loaded.code}`;
        setMessage(reason); return { ok: false as const, reason };
      }
      const bytes = Uint8Array.from(kind === "skill" ? createSkillZip(pack) : createImportZip(pack, tx.at));
      const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/zip" }));
      try {
        const link = document.createElement("a"); link.href = url; link.download = kind === "skill" ? `${packId}.zip` : `${packId}-gbrain.zip`; link.click();
      } finally { URL.revokeObjectURL(url); }
      return { ok: true as const };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "書き出しに失敗しました。";
      setMessage(reason); return { ok: false as const, reason };
    }
  }
  function markResult(txId: string, result: "solved" | "unsolved") {
    const updated = setTxResult(store, txId, result);
    if (!updated.ok) { setMessage(`結果を保存できませんでした: ${updated.code}`); return; }
    try { persist(updated.store); setMessage("利用結果を保存しました。"); } catch { setMessage("結果を保存できませんでした。"); }
  }
  function reset() {
    try { persist({ ...createInitialStore(), rev: store.rev + 1 }); setPrevious(store); setMessage("初期状態に戻しました。"); return true; }
    catch { setMessage("保存に失敗しました。"); return false; }
  }
  function undo() {
    if (!previous) return;
    try { persist({ ...previous, rev: store.rev + 1 }); setPrevious(null); }
    catch { setMessage("保存に失敗しました。"); }
  }
  return { store, ready, mode, query, setQuery, searched, setSearched, message, setMessage, previous, sessionId,
    results: searched ? search(query, store) : [], publish, buy, download, markResult, reset, undo };
}
