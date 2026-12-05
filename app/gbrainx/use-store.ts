import { useEffect, useState } from "react";
import { buy as buyPack, createInitialStore, createSkillZip, decideBuy, hasPurchased, load, search, setTxResult, type Pack, type Page, type SearchResult, type Store } from "../../packages/core/src/index";
import { detectMode, readStore, saveStore, subscribeStore } from "../../packages/web/src/index";
import { createImportZip } from "../../packages/web/src/import-zip";
import { fill, getT, type Lang } from "./i18n";

export function useStore(lang: Lang = "en") {
  const t = getT(lang);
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
      if (result.recovered) setMessage(t.msgRecovered);
    } catch { setMessage(t.msgLoadFailed); }
    void detectMode().then(setMode);
    return subscribeStore(window, (next) => {
      setStore(next.store); setReady(true);
      if (next.recovered) setMessage(t.msgRecovered);
    }, () => { setReady(false); setMessage(t.msgLoadFailed); });
  }, []);

  function persist(next: Store) {
    if (!ready) throw new Error("Store is unavailable");
    saveStore(window.localStorage, next, store.rev);
    setStore(next);
  }
  function publish(draft: Pack | null, pages: Page[]): boolean {
    if (!draft) return false;
    if (store.packs.some((pack) => pack.id === draft.id)) { setMessage(t.msgDuplicateId); return false; }
    try {
      persist({ ...store, rev: store.rev + 1, brain: { pages }, packs: [...store.packs, draft] });
      setMessage(t.msgPublished);
      return true;
    } catch { setMessage(t.msgSaveFailed); return false; }
  }
  function buy(result: SearchResult) {
    const decision = decideBuy(store, result.id, sessionId, result.score);
    if (!decision.ok) { setMessage(fill(t.msgBuyFailed, { reason: t.buyReasons[decision.code] ?? decision.code })); return; }
    const bought = buyPack(store, result.id, sessionId, "web", new Date().toISOString(), crypto.randomUUID(), store.rev, result.score);
    if (!bought.ok) { setMessage(fill(t.msgBuyFailed, { reason: t.buyReasons[bought.code] ?? bought.code })); return; }
    try {
      if (!bought.alreadyPurchased) persist(bought.store);
      setMessage(fill(bought.alreadyPurchased ? t.msgAlreadyBought : t.msgBought, { title: result.title }));
    } catch { setMessage(t.msgBuySaveFailed); }
  }
  function download(packId: string, kind: "skill" | "brain") {
    const tx = store.ledger.find((item) => item.packId === packId);
    const pack = store.packs.find((item) => item.id === packId);
    if (!tx || !pack || !hasPurchased(store, packId)) {
      const reason = t.msgNeedBuy;
      setMessage(reason); return { ok: false as const, reason };
    }
    try {
      const loaded = load(store, packId);
      if (!loaded.ok) {
        const reason = fill(t.msgPackLoadFailed, { code: loaded.code });
        setMessage(reason); return { ok: false as const, reason };
      }
      const bytes = Uint8Array.from(kind === "skill" ? createSkillZip(pack) : createImportZip(pack, tx.at));
      const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/zip" }));
      try {
        const link = document.createElement("a"); link.href = url; link.download = kind === "skill" ? `${packId}.zip` : `${packId}-gbrain.zip`; link.click();
      } finally { URL.revokeObjectURL(url); }
      return { ok: true as const };
    } catch (error) {
      const reason = error instanceof Error ? error.message : t.msgExportFailed;
      setMessage(reason); return { ok: false as const, reason };
    }
  }
  function markResult(txId: string, result: "solved" | "unsolved") {
    const updated = setTxResult(store, txId, result);
    if (!updated.ok) { setMessage(fill(t.msgResultFailed, { code: updated.code })); return; }
    try { persist(updated.store); setMessage(t.msgResultSaved); } catch { setMessage(t.msgResultSaveFailed); }
  }
  function reset() {
    try { persist({ ...createInitialStore(), rev: store.rev + 1 }); setPrevious(store); setMessage(t.msgReset); return true; }
    catch { setMessage(t.msgSaveFailed); return false; }
  }
  function undo() {
    if (!previous) return;
    try { persist({ ...previous, rev: store.rev + 1 }); setPrevious(null); }
    catch { setMessage(t.msgSaveFailed); }
  }
  return { store, ready, mode, query, setQuery, searched, setSearched, message, setMessage, previous, sessionId,
    results: searched ? search(query, store) : [], publish, buy, download, markResult, reset, undo };
}
