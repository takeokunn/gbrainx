import { useReducer, type DragEvent } from "react";
import { createPack, parse, scrub } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState } from "./factory-state";
import { palette } from "../demo/palette";

const card = { background: palette.white, border: `1px solid ${palette.border}`, borderRadius: 20, padding: 20 } as const;
const button = { background: palette.navy, color: palette.white, border: 0, borderRadius: 999, padding: "12px 20px", cursor: "pointer" } as const;

const sample = Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" }))
  .map(([name, markdown]) => ({ name, markdown }));

type SourceFile = { name: string; markdown: string };


async function readEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) return [await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))];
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

export function useFactory(setMessage: (message: string) => void) {
  const [state, dispatch] = useReducer(factoryReducer, initialFactoryState);
  function reset() {
    dispatch({ type: "reset" });
  }
  function load(source: SourceFile[]) {
    const pages = parse(source);
    if (!pages.length) throw new Error("Markdown ファイルがありません。");
    dispatch({ type: "load", pages });
    setMessage(`${pages.length} ページを読み込みました。`);
  }
  async function loadSelected(files: File[]) {
    try { load(await readFiles(files)); } catch (error) { setMessage(error instanceof Error ? error.message : "読み込みに失敗しました。"); }
  }
  async function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    try {
      const items = Array.from(event.dataTransfer.items);
      const entries = items.map((item) => item.webkitGetAsEntry()).filter((entry): entry is FileSystemEntry => entry !== null);
      const files = entries.length ? (await Promise.all(entries.map(readEntry))).flat() : Array.from(event.dataTransfer.files);
      await loadSelected(files);
    } catch (error) { setMessage(error instanceof Error ? error.message : "読み込みに失敗しました。"); }
  }
  function runClassify() {
    dispatch({ type: "classify" });
  }
  const kept = state.pages.filter((page) => page.keep);
  const scrubResults = kept.map((page) => scrub(page.markdown));
  const scrubCount = scrubResults.flatMap((result) => result.scrubbed).reduce((sum, item) => sum + item.count, 0);
  const remaining = scrubResults.reduce((sum, result) => sum + result.remaining, 0);
  function makePack() {
    try {
      const draft = createPack(state.pages, { title: state.title, domain: state.domain, version: "v1", errorSignatures: [state.signature], eval: { without: "事前に記録した結果", with: "事前に記録した結果", recorded: true }, createdAt: new Date().toISOString() });
      dispatch({ type: "draft", draft });
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "パックを作れませんでした。"); }
  }
  function updateField(field: "title" | "domain" | "signature", value: string) {
    dispatch({ type: "field", field, value });
  }
  return { state, reset, load, loadSelected, drop, runClassify, kept, scrubCount, remaining, makePack, updateField, showScrub: () => dispatch({ type: "scrub" }) };
}

type Factory = ReturnType<typeof useFactory>;


function InputGate({ factory }: { factory: Factory }) {
  return <>
    <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { void factory.drop(event); }} style={{ border: `2px dashed ${palette.borderStrong}`, borderRadius: 16, padding: "2rem", background: palette.background }}>
      <label>GBrain フォルダを選択 <input ref={(element) => { element?.setAttribute("webkitdirectory", ""); }} type="file" multiple onChange={(event) => { void factory.loadSelected(Array.from(event.currentTarget.files ?? [])); }} /></label>
      <p>ここにフォルダまたは Markdown ファイルをドロップ</p>
      <button type="button" style={button} onClick={() => factory.load(sample)}>サンプルの GBrain で試す</button>
    </div>
    {factory.state.stage >= 1 && <div><h3>1. 読み込み</h3><p>{factory.state.pages.length} ページ</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{factory.state.pages.map((page) => <span key={page.id} style={{ border: `1px solid ${page.keep ? palette.greenText : palette.borderStrong}`, borderRadius: 999, padding: "6px 10px" }}>{page.title} ({page.class})</span>)}</div><p><button type="button" style={button} onClick={factory.runClassify}>分類する</button></p></div>}
  </>;
}

function ClassifyGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 2) return null;
  return <div><h3>2. 分類</h3><p>保持 {factory.kept.length} ページ、リンク {factory.kept.reduce((sum, page) => sum + page.links.length, 0)} 件</p><button type="button" style={button} onClick={factory.showScrub}>秘密を除去する</button></div>;
}

function ScrubGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 3) return null;
  return <><h3>3. 秘密除去</h3><p>伏せ字 {factory.scrubCount} 件、再スキャン {factory.remaining} 件</p></>;
}

function PackGate({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state } = factory;
  if (state.stage < 3) return null;
  return <>
    <h3>4. パック</h3><p>効果検証は事前に記録した結果です。</p>
    <label>パック名 <input value={state.title} onChange={(event) => factory.updateField("title", event.target.value)} /></label><br />
    <label>ドメイン <input value={state.domain} onChange={(event) => factory.updateField("domain", event.target.value)} /></label><br />
    <label>エラー文の例 <input value={state.signature} onChange={(event) => factory.updateField("signature", event.target.value)} /></label><br />
    <button type="button" style={button} disabled={factory.remaining !== 0 || factory.kept.length === 0} onClick={factory.makePack}>パックを作る</button>
    {state.stage >= 4 && state.draft && <div><p>{state.draft.title} · {state.draft.nodes.length} ページ</p><button type="button" style={button} onClick={publish} disabled={!ready}>出品する</button></div>}
  </>;
}

export function FactoryScreen({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  return <section aria-labelledby="factory" style={{ color: palette.navy, padding: "28px 24px 48px", background: palette.background }}><h2 id="factory">ファクトリー</h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 20 }}>
      <div style={card}><InputGate factory={factory} /><ClassifyGate factory={factory} /></div>
      <div style={card}><h3>4ゲート</h3><div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>{["枝刈り", "蒸留", "秘密除去", "効果測定"].map((label, index) => <div key={label} style={{ textAlign: "center", flex: "1 1 70px" }}><div style={{ margin: "0 auto 8px", width: 54, height: 54, borderRadius: "50%", display: "grid", placeItems: "center", background: factory.state.stage > index ? palette.green : palette.background, color: factory.state.stage > index ? palette.white : palette.navy }}>{index + 1}</div>{label}</div>)}</div><PackGate factory={factory} ready={ready} publish={publish} /></div>
      <div style={{ ...card, background: factory.state.draft ? palette.navy : palette.background, color: factory.state.draft ? palette.white : palette.muted }}><h3>Expert brain</h3>{factory.state.draft ? <><strong>{factory.state.draft.title}</strong><p>{factory.state.draft.nodes.length} ページ</p></> : <p>パックを作成するとここに表示されます。</p>}</div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 20, marginTop: 20 }}>
      <div style={card}><h3>蒸留</h3>{factory.state.draft ? factory.state.draft.nodes.map((node) => <div key={node}><code>{node}</code></div>) : <p>パックの出典を表示します。</p>}</div>
      <div style={card}><ScrubGate factory={factory} />{factory.state.stage < 3 && <><h3>秘密情報の除去</h3><p>分類後に結果を表示します。</p></>}</div>
      <div style={card}><h3>効果測定</h3><p>{factory.state.draft ? factory.state.draft.eval.with : "パック作成後に結果を表示します。"}</p></div>
    </div>
  </section>;
}
