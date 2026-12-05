import { useReducer, useState, type DragEvent } from "react";
import { parse, previewPackRedactions, scrub, type DistilledField, type PackRedaction } from "../../packages/core/src/index";
import { buildFactoryPackInput, createFactoryPack, factoryReducer, initialFactoryState } from "./factory-state";
import { EvaluationFeedback } from "./evaluation-feedback";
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

export function useFactory(setMessage: (message: string) => void, lang: "ja" | "en" = "en") {
  const [state, dispatch] = useReducer(factoryReducer, initialFactoryState);
  const [packError, setPackError] = useState("");
  function reset() {
    dispatch({ type: "reset" });
    setPackError("");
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
    setPackError("");
    try {
      const draft = createFactoryPack(state, new Date().toISOString());
      dispatch({ type: "draft", draft });
      setMessage("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "パックを作れませんでした。";
      if (message === "Static evaluation failed" || message === "Static evaluation input is required") {
        const messages = {
          "Static evaluation failed": { ja: "静的検査に合格しませんでした。出典と評価入力を確認してください。", en: "Static evaluation failed. Check the sources and evaluation inputs." },
          "Static evaluation input is required": { ja: "静的検査の入力が必要です。テスト名またはテストコードを入力してください。", en: "Static evaluation inputs are required. Enter a test name or test code." },
        };
        setMessage("");
        setPackError(messages[message][lang]);
      } else setMessage(message);
    }
  }
  function updateField(field: "title" | "domain" | "signature", value: string) {
    dispatch({ type: "field", field, value });
  }
  return { state, lang, reset, load, loadSelected, drop, runClassify, kept, scrubCount, remaining, makePack, updateField, dispatch, packError };
}

type Factory = ReturnType<typeof useFactory>;


function InputGate({ factory }: { factory: Factory }) {
  return <>
    <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { void factory.drop(event); }} style={{ border: `2px dashed ${palette.borderStrong}`, borderRadius: 16, padding: "2rem", background: palette.background }}>
      <label>GBrain フォルダを選択 <input style={{ display: "block", maxWidth: "100%" }} ref={(element) => { element?.setAttribute("webkitdirectory", ""); }} type="file" multiple onChange={(event) => { void factory.loadSelected(Array.from(event.currentTarget.files ?? [])); }} /></label>
      <p>ここにフォルダまたは Markdown ファイルをドロップ</p>
      <button type="button" style={button} onClick={() => factory.load(sample)}>サンプルの GBrain で試す</button>
    </div>
    {factory.state.stage >= 1 && <div><h3>1. 読み込み</h3><p>{factory.state.pages.length} ページ</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{factory.state.pages.map((page) => <span key={page.id} style={{ border: `1px solid ${page.keep ? palette.greenText : palette.borderStrong}`, borderRadius: 999, padding: "6px 10px" }}>{page.title} ({page.class})</span>)}</div><p><button type="button" style={button} onClick={factory.runClassify}>分類する</button></p></div>}
  </>;
}

function ClassifyGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 2) return null;
  return <div><h3>段落の判定</h3>{factory.state.paragraphs.map((paragraph) => <div key={paragraph.id} data-testid={`paragraph-${paragraph.id}`} style={{ border: `1px solid ${palette.border}`, borderRadius: 10, padding: 10, marginTop: 8 }}><div data-testid={paragraph.confidence < 0.7 && !paragraph.confirmed ? "paragraph-review-pending" : undefined}><code>{paragraph.id}</code> · {paragraph.reason}<p>{paragraph.markdown}</p><button type="button" aria-pressed={paragraph.keep} onClick={() => factory.dispatch({ type: "review", id: paragraph.id, keep: true })}>残す</button> <button type="button" aria-pressed={!paragraph.keep} onClick={() => factory.dispatch({ type: "review", id: paragraph.id, keep: false })}>外す</button></div></div>)}<p>保持 {factory.state.paragraphs.filter(p => p.keep).length} 段落</p><button type="button" style={button} disabled={!factory.state.pruningPassed || !factory.state.paragraphs.some(p => p.keep)} onClick={() => factory.dispatch({ type: "compile" })}>コンパイル＆検証</button></div>;
}

function ScrubGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 3) return null;
  const scrub = factory.state.scrub;
  if (!scrub) return null;
  let redactions: PackRedaction[] | null = null;
  try {
    const { pages, input } = buildFactoryPackInput(factory.state, new Date().toISOString());
    redactions = previewPackRedactions(pages, input);
  } catch { /* The preview is unavailable until pack validation succeeds. */ }
  const ja = factory.lang === "ja";
  return <><h3>{ja ? "秘密情報の除去" : "Redaction review"}</h3>{redactions ? <><p>{ja ? `出品物の伏せ字 ${redactions.length} 件` : `${redactions.length} redactions in the pack`}</p><ul>{redactions.map((item, index) => <li key={index}>{item.location === "summary" ? (ja ? "要約" : "Summary") : `${ja ? "ページ" : "Page"} ${item.location.pageId}`} · <code>{item.symbol}</code> · {item.kind} · {item.origin === "ambiguous" ? (ja ? "既存か生成か判別できません" : "Cannot determine whether existing or generated") : item.origin === "existing" ? (ja ? "既存" : "Existing") : (ja ? "生成" : "Generated")}</li>)}</ul></> : <p role="status">{ja ? "パックの入力と検査を完了すると伏せ字を確認できます。現在は確認できません。" : "Complete pack inputs and checks to review redactions. Review is currently unavailable."}</p>}<button type="button" disabled={redactions === null || scrub.result.remaining !== 0 || scrub.confirmed} onClick={() => factory.dispatch({ type: "confirm-scrub" })}>{ja ? "確認した" : "Confirm"}</button></>;
}

function PackGate({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state } = factory;
  if (state.stage < 3) return null;
  return <>
    <h3>パック</h3>
    {factory.packError && <p role="alert">{factory.packError}</p>}
    <label>パック名 <input value={state.title} onChange={(event) => factory.updateField("title", event.target.value)} /></label><br />
    <label>ドメイン <input value={state.domain} onChange={(event) => factory.updateField("domain", event.target.value)} /></label><br />
    <label>エラー文の例 <input value={state.signature} onChange={(event) => factory.updateField("signature", event.target.value)} /></label><br />
    <button type="button" style={button} disabled={!state.pruningPassed || !state.distillationCheck?.passed || !state.scrub?.confirmed || !state.evaluation.static?.passed || !state.evaluation.keyword?.passed || !state.evaluation.problem.trim()} onClick={factory.makePack}>パックを作る</button>
    <EvaluationFeedback state={state} lang={factory.lang} dispatch={factory.dispatch} />
    {state.stage >= 4 && state.draft && <div><p>{state.draft.title} · {state.draft.nodes.length} ページ</p><button type="button" style={button} onClick={publish} disabled={!ready}>出品する</button></div>}
  </>;
}

export function FactoryScreen({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state, dispatch } = factory;
  const fields: DistilledField[] = ["symptom", "cause", "fix", "avoid", "verify"];
  const fieldLabels: Record<DistilledField, string> = { symptom: "症状", cause: "原因", fix: "直し方", avoid: "避けること", verify: "確認方法" };
  const evaluation = state.evaluation;
  function updateEvaluation(patch: Partial<typeof evaluation>) {
    const next = { ...evaluation, ...patch };
    dispatch({ type: "evaluation-input", problem: next.problem, testNames: next.testNames, testCode: next.testCode, keywords: next.keywords });
  }
  return <section aria-labelledby="factory" style={{ color: palette.navy, padding: "28px 24px 48px", background: palette.background }}><h2 id="factory">ファクトリー</h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 20 }}>
      <div style={card}><InputGate factory={factory} /><ClassifyGate factory={factory} /></div>
      <div style={card}><h3>4ゲート</h3><div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>{["枝刈り", "蒸留", "秘密除去", "効果測定"].map((label, index) => <div key={label} style={{ textAlign: "center", flex: "1 1 70px" }}><div style={{ margin: "0 auto 8px", width: 54, height: 54, borderRadius: "50%", display: "grid", placeItems: "center", background: [state.pruningPassed, state.distillationCheck?.passed, state.scrub?.confirmed, state.evaluation.static?.passed && state.evaluation.keyword?.passed][index] ? palette.green : palette.background, color: palette.navy }}>{index + 1}</div>{label}</div>)}</div><PackGate factory={factory} ready={ready} publish={publish} /></div>
      <div style={{ ...card, background: factory.state.draft ? palette.navy : palette.background, color: factory.state.draft ? palette.white : palette.muted }}><h3>Expert brain</h3>{factory.state.draft ? <><strong>{factory.state.draft.title}</strong><p>{factory.state.draft.nodes.length} ページ</p></> : <p>パックを作成するとここに表示されます。</p>}</div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 20, marginTop: 20 }}>
      <div style={card} data-testid="gate-prune" data-status={state.pruningPassed ? "passed" : "pending"}><h3>枝刈り</h3><p>{state.unconfirmed ? "要確認の段落があります。" : state.pruningPassed ? "判定完了" : "分類後に結果を表示します。"}</p></div>
      <div style={card} data-testid="gate-distill" data-status={state.distillationCheck?.passed ? "passed" : "pending"}><h3>蒸留</h3>{state.distilled ? <>{!!state.distilled.fallbackCandidates?.length && <p>保持した段落から低確信度の候補を表示しています。内容を確認し、5項目を記入してください。</p>}{fields.map((field) => { const entries = state.distilled!.fields[field]; const candidates = state.distilled!.fallbackCandidates?.filter(candidate => (candidate.field ?? "symptom") === field) ?? []; return <div key={field}><label style={{ display: "block" }}>{field}<textarea data-testid={`distill-${field}`} value={entries.map(entry => entry.text).join("\n")} onChange={(event) => dispatch({ type: "distill-field", field, entries: [{ text: event.target.value, sourceId: entries[0]?.sourceId ?? state.distilled!.sourceIds[0] ?? "" }] })} /><small>{entries.map(entry => entry.sourceId).join(", ")}</small></label>{candidates.length > 0 && <div data-testid={field === "symptom" ? "distill-fallback-candidates" : `distill-fallback-${field}`}><ul>{candidates.map((candidate, index) => <li key={`${candidate.sourceId}-${index}`}><p>{candidate.text}</p><small>出典 {candidate.sourceId} · 確信度 {candidate.confidence}</small><br /><button type="button" onClick={() => dispatch({ type: "distill-field", field, entries: [{ text: candidate.text, sourceId: candidate.sourceId }] })}>{fieldLabels[field]}に使う</button></li>)}</ul></div>}</div>; })}<label>検索語（改行区切り）<textarea value={state.distilled.errorSignatures.join("\n")} onChange={(event) => dispatch({ type: "signatures", values: event.target.value.split("\n").filter(Boolean) })} /></label></> : <p>コンパイル後に結果を表示します。</p>}</div>
      <div style={card} data-testid="gate-scrub" data-status={state.scrub?.confirmed && state.scrub.result.remaining === 0 ? "passed" : "pending"}><ScrubGate factory={factory} />{!state.scrub && <><h3>秘密情報の除去</h3><p>コンパイル後に結果を表示します。</p></>}</div>
      <div style={card} data-testid="gate-evaluation" data-status={evaluation.static?.passed && evaluation.keyword?.passed ? "passed" : "pending"}><h3>効果測定</h3>{state.distilled && <><label>課題<textarea data-testid="evaluation-problem" value={evaluation.problem} onChange={(event) => updateEvaluation({ problem: event.target.value })} /></label><label>テスト名（改行区切り）<textarea value={evaluation.testNames.join("\n")} onChange={(event) => updateEvaluation({ testNames: event.target.value.split("\n") })} /></label><label>テストコード<textarea value={evaluation.testCode.join("\n")} onChange={(event) => updateEvaluation({ testCode: event.target.value.split("\n") })} /></label><label>合言葉（カンマ区切り）<input data-testid="evaluation-keywords" value={evaluation.keywords.join(", ")} onChange={(event) => updateEvaluation({ keywords: event.target.value.split(",").map(v => v.trim()).filter(Boolean) })} /></label><p data-testid="evaluation-stage-0" data-status={evaluation.static?.passed ? "passed" : "pending"}>静的検査 {evaluation.static?.passed ? "✓" : "未完了"}</p><p data-testid="evaluation-stage-1" data-status={evaluation.keyword?.passed ? "passed" : "pending"}>合言葉 {evaluation.keyword?.passed ? "✓" : "未完了"}</p></>}</div>
    </div>
  </section>;
}
