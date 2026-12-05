import { useEffect, useState } from "react";
import { buy as buyPack, createInitialStore, createSkillZip, decideBuy, hasPurchased, load, setTxResult, type Pack, type SearchResult, type Store } from "../../packages/core/src/index";
import { readStore, saveStore, subscribeStore } from "../../packages/web/src/index";
import { createImportZip } from "../../packages/web/src/import-zip";
import { fill, getT, type Lang } from "./i18n";

// The browser refused the write for size; nothing smaller can stand in for the pack's text.
const isQuotaError = (error: unknown) => error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22);

export function useStore(lang: Lang = "en") {
  const t = getT(lang);
  const [store, setStore] = useState<Store>(() => createInitialStore());
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  // Confirmations are announced to screen readers only; failures stay visible.
  const [quiet, setQuiet] = useState(false);
  const [previous, setPrevious] = useState<Store | null>(null);
  const [sessionId, setSessionId] = useState("");
  const say = (text: string) => { setMessage(text); setQuiet(false); };
  const confirmed = (text: string) => { setMessage(text); setQuiet(true); };

  useEffect(() => {
    setSessionId(crypto.randomUUID());
    try {
      const result = readStore(window.localStorage);
      setStore(result.store); setReady(true);
      if (result.recovered) say(t.msgRecovered);
    } catch { say(t.msgLoadFailed); }
    return subscribeStore(window, (next) => {
      setStore(next.store); setReady(true);
      if (next.recovered) say(t.msgRecovered);
    }, () => { setReady(false); say(t.msgLoadFailed); });
  }, []);

  function persist(next: Store) {
    if (!ready) throw new Error("Store is unavailable");
    saveStore(window.localStorage, next, store.rev);
    setStore(next);
  }
  function publish(draft: Pack | null): boolean {
    if (!draft) return false;
    if (store.packs.some((pack) => pack.id === draft.id)) { say(t.msgDuplicateId); return false; }
    try {
      persist({ ...store, rev: store.rev + 1, packs: [...store.packs, draft] });
      confirmed(t.msgPublished);
      return true;
    } catch (error) { say(isQuotaError(error) ? t.msgPackTooLarge : t.msgSaveFailed); return false; }
  }
  // Returns the id of the purchase transaction, or null when nothing was bought.
  function buy(result: SearchResult): string | null {
    const decision = decideBuy(store, result.id, sessionId, result.score);
    if (!decision.ok) { say(fill(t.msgBuyFailed, { reason: t.buyReasons[decision.code] ?? decision.code })); return null; }
    const bought = buyPack(store, result.id, sessionId, "web", new Date().toISOString(), crypto.randomUUID(), store.rev, result.score);
    if (!bought.ok) { say(fill(t.msgBuyFailed, { reason: t.buyReasons[bought.code] ?? bought.code })); return null; }
    try {
      if (!bought.alreadyPurchased) persist(bought.store);
      confirmed(fill(bought.alreadyPurchased ? t.msgAlreadyBought : t.msgBought, { title: result.title }));
      return bought.tx.id;
    } catch { say(t.msgBuySaveFailed); return null; }
  }
  function download(packId: string, kind: "skill" | "brain") {
    const tx = store.ledger.find((item) => item.packId === packId);
    const pack = store.packs.find((item) => item.id === packId);
    if (!tx || !pack || !hasPurchased(store, packId)) {
      const reason = t.msgNeedBuy;
      say(reason); return { ok: false as const, reason };
    }
    try {
      const loaded = load(store, packId);
      if (!loaded.ok) {
        const reason = fill(t.msgPackLoadFailed, { code: loaded.code });
        say(reason); return { ok: false as const, reason };
      }
      const bytes = Uint8Array.from(kind === "skill" ? createSkillZip(pack) : createImportZip(pack, tx.at));
      const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/zip" }));
      try {
        const link = document.createElement("a"); link.href = url; link.download = kind === "skill" ? `${packId}.zip` : `${packId}-gbrain.zip`; link.click();
      } finally { URL.revokeObjectURL(url); }
      return { ok: true as const };
    } catch (error) {
      const reason = error instanceof Error ? error.message : t.msgExportFailed;
      say(reason); return { ok: false as const, reason };
    }
  }
  function markResult(txId: string, result: "solved" | "unsolved") {
    const updated = setTxResult(store, txId, result);
    if (!updated.ok) { say(fill(t.msgResultFailed, { code: updated.code })); return; }
    try { persist(updated.store); confirmed(t.msgResultSaved); } catch { say(t.msgResultSaveFailed); }
  }
  function reset() {
    try { persist({ ...createInitialStore(), rev: store.rev + 1 }); setPrevious(store); confirmed(t.msgReset); return true; }
    catch { say(t.msgSaveFailed); return false; }
  }
  function undo() {
    if (!previous) return;
    try { persist({ ...previous, rev: store.rev + 1 }); setPrevious(null); }
    catch { say(t.msgSaveFailed); }
  }
  return { store, ready, message, quiet, setMessage: say, previous, sessionId, publish, buy, download, markResult, reset, undo };
}
