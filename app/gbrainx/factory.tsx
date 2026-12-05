import { useReducer, type DragEvent } from "react";
import { createPack, parse, scrub } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState } from "./factory-state";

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
    <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { void factory.drop(event); }} style={{ border: "1px dashed", padding: "1rem" }}>
      <label>GBrain フォルダを選択 <input ref={(element) => { element?.setAttribute("webkitdirectory", ""); }} type="file" multiple onChange={(event) => { void factory.loadSelected(Array.from(event.currentTarget.files ?? [])); }} /></label>
      <p>ここにフォルダまたは Markdown ファイルをドロップ</p>
      <button type="button" onClick={() => factory.load(sample)}>サンプルの GBrain で試す</button>
    </div>
    {factory.state.stage >= 1 && <div><h3>1. 読み込み</h3><p>{factory.state.pages.length} ページ</p><ul>{factory.state.pages.map((page) => <li key={page.id}>{page.title} ({page.class})</li>)}</ul><button type="button" onClick={factory.runClassify}>分類する</button></div>}
  </>;
}

function ClassifyGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 2) return null;
  return <div><h3>2. 分類</h3><p>保持 {factory.kept.length} ページ、リンク {factory.kept.reduce((sum, page) => sum + page.links.length, 0)} 件</p><button type="button" onClick={factory.showScrub}>秘密を除去する</button></div>;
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
    <button type="button" disabled={factory.remaining !== 0 || factory.kept.length === 0} onClick={factory.makePack}>パックを作る</button>
    {state.stage >= 4 && state.draft && <div><p>{state.draft.title} · {state.draft.nodes.length} ページ</p><button type="button" onClick={publish} disabled={!ready}>出品する</button></div>}
  </>;
}

export function FactoryScreen({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  return <section aria-labelledby="factory"><h2 id="factory">ファクトリー</h2>
    <InputGate factory={factory} />
    <ClassifyGate factory={factory} />
    <div><ScrubGate factory={factory} /><PackGate factory={factory} ready={ready} publish={publish} /></div>
  </section>;
}
