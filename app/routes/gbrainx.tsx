import { useEffect, useRef, useState } from "react";
import { classify, createInitialStore, createPack, createSkillZip, parse, purchase, scrub, search, type Pack, type Page, type Store } from "../../packages/core/src/index";
import { calculateEarnings, detectMode, readStore, saveStore, subscribeStore } from "../../packages/web/src/index";

const sample = Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" }))
  .map(([name, markdown]) => ({ name, markdown }));

type SourceFile = { name: string; markdown: string };

async function readEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return [await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))];
  }
  if (!entry.isDirectory) return [];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const files: File[] = [];
  while (true) {
    const entries = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!entries.length) return files;
    for (const child of entries) files.push(...await readEntry(child));
  }
}

async function readFiles(files: File[]): Promise<SourceFile[]> {
  return Promise.all(files.filter((file) => /\.md$/i.test(file.name)).map(async (file) => ({ name: file.name, markdown: await file.text() })));
}

export function meta() { return [{ title: "GBrainX" }]; }

export default function Gbrainx() {
  const [store, setStore] = useState<Store>(() => createInitialStore());
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"browser" | "local">("browser");
  const [pages, setPages] = useState<Page[]>([]);
  const [stage, setStage] = useState(0);
  const [draft, setDraft] = useState<Pack | null>(null);
  const [title, setTitle] = useState("Stripe Double-Charge Prevention");
  const [signature, setSignature] = useState("duplicate charge");
  const [domain, setDomain] = useState("payments");
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState("");
  const [previous, setPrevious] = useState<Store | null>(null);
  const [sessionId, setSessionId] = useState("");
  const directoryInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    directoryInput.current?.setAttribute("webkitdirectory", "");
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
  function load(source: SourceFile[]) {
    const parsed = parse(source);
    if (!parsed.length) throw new Error("Markdown ファイルがありません。");
    setPages(parsed);
    setStage(1);
    setDraft(null);
    setMessage(`${parsed.length} ページを読み込みました。`);
  }
  async function loadSelected(files: File[]) {
    try { load(await readFiles(files)); } catch (error) { setMessage(error instanceof Error ? error.message : "読み込みに失敗しました。"); }
  }
  async function drop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    try {
      const items = Array.from(event.dataTransfer.items);
      const entries = items.map((item) => item.webkitGetAsEntry()).filter((entry): entry is FileSystemEntry => entry !== null);
      const files = entries.length ? (await Promise.all(entries.map(readEntry))).flat() : Array.from(event.dataTransfer.files);
      await loadSelected(files);
    } catch (error) { setMessage(error instanceof Error ? error.message : "読み込みに失敗しました。"); }
  }
  function runClassify() {
    setPages(pages.map((page) => { const category = classify(page); return { ...page, class: category, keep: category === "expertise" }; }));
    setStage(2);
  }
  const kept = pages.filter((page) => page.keep);
  const scrubResults = kept.map((page) => scrub(page.markdown));
  const scrubCount = scrubResults.flatMap((result) => result.scrubbed).reduce((sum, item) => sum + item.count, 0);
  const remaining = scrubResults.reduce((sum, result) => sum + result.remaining, 0);
  function makePack() {
    try {
      const pack = createPack(pages, { title, domain, version: "v1", errorSignatures: [signature], eval: { without: "事前に記録した結果", with: "事前に記録した結果", recorded: true }, createdAt: new Date().toISOString() });
      setDraft(pack); setStage(4); setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "パックを作れませんでした。"); }
  }
  function publish() {
    if (!draft) return;
    if (store.packs.some((pack) => pack.id === draft.id)) { setMessage("同じ ID のパックが既にあります。別のパック名を指定してください。"); return; }
    try {
      persist({ ...store, brain: { pages }, packs: [...store.packs, draft] });
      setMessage("パックを出品しました。");
    } catch { setMessage("保存に失敗しました。"); }
  }
  function buy(pack: Pack) {
    const at = new Date().toISOString();
    const result = purchase(store, pack.id, sessionId, "web", at, crypto.randomUUID());
    if (!result.ok) { setMessage(result.reason); return; }
    try { persist(result.store); setMessage(`${pack.title} を購入しました。`); } catch { setMessage("購入を保存できませんでした。"); }
  }
  function download(pack: Pack) {
    if (!store.ledger.some((tx) => tx.packId === pack.id)) { setMessage("スキルを書き出すには購入が必要です。"); return; }
    try {
      const bytes = Uint8Array.from(createSkillZip(pack));
      const url = URL.createObjectURL(new Blob([bytes.buffer], { type: "application/zip" }));
      const link = document.createElement("a"); link.href = url; link.download = `${pack.id}.zip`; link.click(); URL.revokeObjectURL(url);
    } catch (error) { setMessage(error instanceof Error ? error.message : "書き出しに失敗しました。"); }
  }
  function reset() {
    try { setPrevious(store); persist(createInitialStore()); setPages([]); setStage(0); setDraft(null); setMessage("初期状態に戻しました。"); } catch { setMessage("保存に失敗しました。"); }
  }
  const results = searched ? search(query, store.packs) : [];
  const earnings = calculateEarnings(store);

  return <main style={{ maxWidth: 900, margin: "auto", padding: "2rem", lineHeight: 1.6 }}>
    <header><h1>GBrainX</h1><p>{mode === "local" ? "ローカルサーバーを検出しました。データはこのブラウザに保存されます。" : "ブラウザ版"}</p><button type="button" onClick={reset} disabled={!ready}>初期状態に戻す</button>{previous && <button type="button" onClick={() => { try { persist(previous); setPrevious(null); } catch { setMessage("保存に失敗しました。"); } }}>元に戻す</button>}</header>
    {message && <p role="status">{message}</p>}
    <section aria-labelledby="factory"><h2 id="factory">ファクトリー</h2>
      <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { void drop(event); }} style={{ border: "1px dashed", padding: "1rem" }}>
        <label>GBrain フォルダを選択 <input ref={directoryInput} type="file" multiple onChange={(event) => { void loadSelected(Array.from(event.currentTarget.files ?? [])); }} /></label>
        <p>ここにフォルダまたは Markdown ファイルをドロップ</p>
        <button type="button" onClick={() => load(sample)}>サンプルの GBrain で試す</button>
      </div>
      {stage >= 1 && <div><h3>1. 読み込み</h3><p>{pages.length} ページ</p><ul>{pages.map((page) => <li key={page.id}>{page.title} ({page.class})</li>)}</ul><button type="button" onClick={runClassify}>分類する</button></div>}
      {stage >= 2 && <div><h3>2. 分類</h3><p>保持 {kept.length} ページ、リンク {kept.reduce((sum, page) => sum + page.links.length, 0)} 件</p><button type="button" onClick={() => setStage(3)}>秘密を除去する</button></div>}
      {stage >= 3 && <div><h3>3. 秘密除去</h3><p>伏せ字 {scrubCount} 件、再スキャン {remaining} 件</p><h3>4. パック</h3><p>効果検証は事前に記録した結果です。</p>
        <label>パック名 <input value={title} onChange={(event) => { setTitle(event.target.value); setDraft(null); setStage(3); }} /></label><br />
        <label>ドメイン <input value={domain} onChange={(event) => { setDomain(event.target.value); setDraft(null); setStage(3); }} /></label><br />
        <label>エラー文の例 <input value={signature} onChange={(event) => { setSignature(event.target.value); setDraft(null); setStage(3); }} /></label><br />
        <button type="button" disabled={remaining !== 0 || kept.length === 0} onClick={makePack}>パックを作る</button>
      </div>}
      {stage >= 4 && draft && <div><p>{draft.title} · {draft.nodes.length} ページ</p><button type="button" onClick={publish} disabled={!ready}>出品する</button></div>}
    </section>
    <section aria-labelledby="market"><h2 id="market">マーケットで探す</h2><form onSubmit={(event) => { event.preventDefault(); setSearched(true); }}><label>検索 <input value={query} onChange={(event) => setQuery(event.target.value)} /></label> <button type="submit">検索する</button></form>
      {searched && results.length === 0 && <p>一致するパックはありません。</p>}
      <ul>{results.map(({ pack, score }) => <li key={pack.id}><strong>{pack.title}</strong> · 一致度 {Math.round(score * 100)}% · ${pack.priceUsd.toFixed(2)} <button type="button" onClick={() => buy(pack)} disabled={!ready || !sessionId}>購入する</button> <button type="button" disabled={!store.ledger.some((tx) => tx.packId === pack.id)} onClick={() => download(pack)}>スキルを書き出す</button></li>)}</ul>
    </section>
    <section aria-labelledby="earnings"><h2 id="earnings">収益</h2><p>{store.ledger.length ? "テストデータ ＋ 実際の取引" : "デモ用テストデータ"}</p><p>作者収益 ${earnings.balanceUsd.toFixed(2)}</p><p>30日間の収益 ${earnings.earned30dUsd.toFixed(2)} · 利用 {earnings.uses30d} 回</p><p>購入者残高 ${store.wallet.buyerUsd.toFixed(2)}</p></section>
  </main>;
}
