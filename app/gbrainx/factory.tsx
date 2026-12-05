import { useMemo, useReducer, useRef, useState, type DragEvent } from "react";
import { parse, previewPackRedactions, scrub, type DistilledField, type PackRedaction } from "../../packages/core/src/index";
import { buildFactoryPackInput, createFactoryPack, factoryReducer, initialFactoryState } from "./factory-state";
import { EvaluationFeedback } from "./evaluation-feedback";
import { readImportEntries, readImportFiles, type ImportProgress } from "../../packages/web/src/import-input";
import { ScrollList } from "./scroll-list";
import { getDict } from "../demo/i18n";
import { palette } from "../demo/palette";
import { fill, getT, type Lang } from "./i18n";
import { Brain, factoryPanelStyle, FactoryResults, GateIcon } from "../demo/factory-view";

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const card = { ...factoryPanelStyle, padding: 20, minWidth: 0 } as const;
const button = { background: palette.navy, color: palette.white, border: 0, borderRadius: 999, padding: "12px 20px", cursor: "pointer" } as const;

const sample = Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" }))
  .map(([name, markdown]) => ({ name, markdown }));

type SourceFile = { name: string; markdown: string };


export function useFactory(setMessage: (message: string) => void, lang: Lang = "en", existingIds: string[] = []) {
  const t = getT(lang);
  const [state, dispatch] = useReducer(factoryReducer, initialFactoryState);
  const [packError, setPackError] = useState("");
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [importing, setImporting] = useState(false);
  const importGeneration = useRef(0);
  function reset() {
    importGeneration.current++;
    setImporting(false);
    setImportProgress(null);
    dispatch({ type: "reset" });
    setPackError("");
  }
  function load(source: SourceFile[]) {
    const pages = parse(source);
    if (!pages.length) throw new Error(t.noMarkdown);
    dispatch({ type: "load", pages });
    setMessage(fill(t.loaded, { n: pages.length }));
  }
  async function loadImport(read: (onProgress: (progress: ImportProgress) => void) => ReturnType<typeof readImportFiles>) {
    const generation = ++importGeneration.current;
    setImporting(true);
    try {
      const result = await read((progress) => { if (generation === importGeneration.current) setImportProgress(progress); });
      if (generation !== importGeneration.current) return;
      setImportProgress(result.progress);
      load(result.files);
    } catch (error) { if (generation === importGeneration.current) setMessage(error instanceof Error ? error.message : t.loadFailed); }
    finally { if (generation === importGeneration.current) setImporting(false); }
  }
  async function loadSelected(files: File[]) {
    await loadImport((onProgress) => readImportFiles(files, onProgress));
  }
  async function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    try {
      const items = Array.from(event.dataTransfer.items);
      const entries = items.map((item) => typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null).filter((entry): entry is FileSystemEntry => entry !== null);
      const files = Array.from(event.dataTransfer.files);
      await loadImport((onProgress) => entries.length ? readImportEntries(entries, onProgress) : readImportFiles(files, onProgress));
    } catch (error) { setMessage(error instanceof Error ? error.message : t.loadFailed); }
  }
  function runClassify() {
    dispatch({ type: "classify" });
  }
  const kept = useMemo(() => state.pages.filter((page) => page.keep), [state.pages]);
  const { scrubCount, remaining } = useMemo(() => {
    const results = kept.map((page) => scrub(page.markdown));
    return { scrubCount: results.flatMap((result) => result.scrubbed).reduce((sum, item) => sum + item.count, 0), remaining: results.reduce((sum, result) => sum + result.remaining, 0) };
  }, [kept]);
  function makePack() {
    setPackError("");
    try {
      const draft = createFactoryPack(state, new Date().toISOString(), existingIds);
      dispatch({ type: "draft", draft });
      setMessage("");
    } catch (error) {
      const message = error instanceof Error ? error.message : t.packFailed;
      if (message === "Static evaluation failed" || message === "Static evaluation input is required" || message === "Compilation is required") {
        const messages = {
          "Static evaluation failed": { ja: "静的検査に合格しませんでした。出典と評価入力を確認してください。", en: "Static evaluation failed. Check the sources and evaluation inputs." },
          "Static evaluation input is required": { ja: "静的検査の入力が必要です。テスト名またはテストコードを入力してください。", en: "Static evaluation inputs are required. Enter a test name or test code." },
          "Compilation is required": { ja: "コンパイルが必要です。", en: "Compile before creating a pack." },
        };
        setMessage("");
        setPackError(messages[message][lang]);
      } else setMessage(message);
    }
  }
  function updateField(field: "title" | "domain" | "signature", value: string) {
    dispatch({ type: "field", field, value });
  }
  return { state, lang, reset, load, loadSelected, drop, runClassify, kept, scrubCount, remaining, makePack, updateField, dispatch, packError, importProgress, importing };
}

type Factory = ReturnType<typeof useFactory>;


function PickButton({ label, disabled, directory, onFiles }: { label: string; disabled: boolean; directory?: boolean; onFiles: (files: File[]) => void }) {
  return <label className="app-pick" data-disabled={disabled || undefined}>
    <input
      className="app-vh"
      type="file"
      multiple
      disabled={disabled}
      accept={directory ? undefined : ".md,.markdown,text/markdown"}
      ref={(element) => { if (directory) element?.setAttribute("webkitdirectory", ""); }}
      onChange={(event) => { const input = event.currentTarget; const files = Array.from(input.files ?? []); input.value = ""; onFiles(files); }}
    />
    {label}
  </label>;
}

function InputGate({ factory }: { factory: Factory }) {
  const t = getT(factory.lang);
  return <>
    <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.memTitle}</h2>
    <div className="app-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { if (!factory.importing) void factory.drop(event); else event.preventDefault(); }}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
      <div className="app-pick-row">
        <PickButton label={t.selectFolder} directory disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
        <PickButton label={t.selectFiles} disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
      </div>
      <p style={{ margin: 0, fontSize: 13, color: palette.muted, textAlign: "center" }}>{t.dropHint}</p>
    </div>
    <button type="button" disabled={factory.importing} style={{ ...button, fontWeight: 600, fontSize: 14 }} onClick={() => factory.load(sample)}>{t.trySample}</button>
    {factory.importProgress && <div aria-live="polite">
      <p role="status" style={{ margin: 0, fontWeight: 600, color: factory.importing ? palette.muted : palette.greenText }}>{factory.importing ? t.importing : t.importDone}</p>
      <p data-testid="upload-progress">{fill(t.scanProgress, { scanned: factory.importProgress.scanned, loaded: factory.importProgress.loaded })}</p>
      {!factory.importing && <div data-testid="upload-summary"><p>{t.uploadLoaded} <span data-testid="upload-loaded">{factory.importProgress.loaded}</span>{t.countUnit}</p><p>{t.excludedLead} {t.exExt} <span data-testid="upload-excluded-extension">{factory.importProgress.excludedExtension}</span>{t.countUnit}{t.listSep}{t.exPath} <span data-testid="upload-excluded-path">{factory.importProgress.excludedPath}</span>{t.countUnit}{t.listSep}{t.exLarge} <span data-testid="upload-too-large">{factory.importProgress.tooLarge}</span>{t.countUnit}{t.listSep}{t.exUnreadable} <span data-testid="upload-unreadable">{factory.importProgress.unreadable}</span>{t.countUnit}{t.listSep}{t.exDup} <span data-testid="upload-duplicate">{factory.importProgress.duplicate}</span>{t.countUnit}{t.listSep}{t.exLimit} <span data-testid="upload-over-limit">{factory.importProgress.overLimit}</span>{t.countUnit}</p></div>}
    </div>}
    {factory.state.stage >= 1 && <div><h3>{t.loadStep}</h3><p>{fill(t.pageCount, { n: factory.state.pages.length })}</p><ScrollList lang={factory.lang} label={t.classList} items={factory.state.pages} render={(page) => <div key={page.id} style={{ borderBottom: `1px solid ${palette.border}`, padding: "6px 10px" }}>{page.title} ({page.class})</div>} /><p><button type="button" style={button} onClick={factory.runClassify}>{t.classify}</button></p></div>}
  </>;
}

function ClassifyGate({ factory }: { factory: Factory }) {
  if (factory.state.stage < 2) return null;
  const t = getT(factory.lang);
  return <div><h3>{t.paraTitle}</h3><ScrollList lang={factory.lang} label={t.paraTitle} items={factory.state.paragraphs} render={(paragraph) => <div key={paragraph.id} data-testid={`paragraph-${paragraph.id}`} style={{ border: `1px solid ${palette.border}`, borderRadius: 10, padding: 10, marginTop: 8 }}><div data-testid={paragraph.confidence < 0.7 && !paragraph.confirmed ? "paragraph-review-pending" : undefined}><code>{paragraph.id}</code> · {paragraph.reason}<p>{paragraph.markdown}</p><button type="button" aria-pressed={paragraph.keep} onClick={() => factory.dispatch({ type: "review", id: paragraph.id, keep: true })}>{t.keep}</button> <button type="button" aria-pressed={!paragraph.keep} onClick={() => factory.dispatch({ type: "review", id: paragraph.id, keep: false })}>{t.drop}</button></div></div>} /><p>{fill(t.keptCount, { n: factory.state.paragraphs.filter(p => p.keep).length })}</p><button type="button" style={button} disabled={!factory.state.pruningPassed || !factory.state.paragraphs.some(p => p.keep)} onClick={() => factory.dispatch({ type: "compile", emptyFieldText: getDict(factory.lang).distillEmpty })}>{t.compile}</button></div>;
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
  return <><h3>{ja ? "秘密情報の除去" : "Redaction review"}</h3>{redactions ? <><p>{ja ? `出品物の伏せ字 ${redactions.length} 件` : `${redactions.length} redactions in the pack`}</p><ScrollList lang={factory.lang} label={getT(factory.lang).redactionList} items={redactions} render={(item, index) => <div key={index}>{item.location === "summary" ? (ja ? "要約" : "Summary") : `${ja ? "ページ" : "Page"} ${item.location.pageId}`} · <code>{item.symbol}</code> · {item.kind} · {item.origin === "ambiguous" ? (ja ? "既存か生成か判別できません" : "Cannot determine whether existing or generated") : item.origin === "existing" ? (ja ? "既存" : "Existing") : (ja ? "生成" : "Generated")}</div>} /></> : <p role="status">{ja ? "パックの入力と検査を完了すると伏せ字を確認できます。現在は確認できません。" : "Complete pack inputs and checks to review redactions. Review is currently unavailable."}</p>}<button type="button" disabled={redactions === null || scrub.result.remaining !== 0 || scrub.confirmed} onClick={() => factory.dispatch({ type: "confirm-scrub" })}>{ja ? "確認した" : "Confirm"}</button></>;
}

function PackGate({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state } = factory;
  if (state.stage < 3) return null;
  const t = getT(factory.lang);
  return <>
    <h3>{t.packTitle}</h3>
    {factory.packError && <p role="alert">{factory.packError}</p>}
    <label>{t.packName} <input value={state.title} onChange={(event) => factory.updateField("title", event.target.value)} /></label><br />
    <label>{t.domain} <input value={state.domain} onChange={(event) => factory.updateField("domain", event.target.value)} /></label><br />
    <label>{t.signature} <input value={state.signature} onChange={(event) => factory.updateField("signature", event.target.value)} /></label><br />
    <button type="button" style={button} disabled={!state.pruningPassed || !state.distillationCheck?.passed || !state.scrub?.confirmed || !state.evaluation.static?.passed || !state.evaluation.keyword?.passed || !state.evaluation.problem.trim()} onClick={factory.makePack}>{t.makePack}</button>
    <EvaluationFeedback state={state} lang={factory.lang} dispatch={factory.dispatch} />
    {state.stage >= 4 && state.draft && <div><p>{fill(t.packPages, { title: state.draft.title, n: state.draft.nodes.length })}</p><button type="button" style={button} onClick={publish} disabled={!ready}>{t.publish}</button></div>}
  </>;
}

export function FactoryScreen({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state, dispatch } = factory;
  const fields: DistilledField[] = ["symptom", "cause", "fix", "avoid", "verify"];
  const t = getT(factory.lang);
  const fieldLabels: Record<DistilledField, string> = t.fields;
  const evaluation = state.evaluation;
  function updateEvaluation(patch: Partial<typeof evaluation>) {
    const next = { ...evaluation, ...patch };
    dispatch({ type: "evaluation-input", problem: next.problem, testNames: next.testNames, testCode: next.testCode, keywords: next.keywords });
  }
  const passed = [state.pruningPassed, state.distillationCheck?.passed, state.scrub?.confirmed, state.evaluation.static?.passed && state.evaluation.keyword?.passed].map(Boolean);
  const css = `.app-factory{font-size:14px;line-height:1.5;font-family:"Inter","Noto Sans JP",sans-serif}.app-factory h3{margin:0 0 10px;font-size:14px;font-weight:600}.app-factory-top{display:flex;flex-wrap:wrap;gap:20px;align-items:stretch}.app-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}.app-drop{flex:1 1 auto;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;border:2px dashed ${palette.borderStrong};border-radius:16px;background:${palette.background};color:${palette.navy}}.app-pick-row{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.app-pick{position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 18px;border:1.5px solid ${palette.navy};border-radius:999px;background:${palette.white};color:${palette.navy};font-size:13px;font-weight:700;cursor:pointer}.app-pick:hover:not([data-disabled]){background:${palette.bluePale}}.app-pick:focus-within{outline:2px solid ${palette.blue};outline-offset:2px}.app-pick[data-disabled]{opacity:.5;cursor:default}.app-factory button:focus-visible{outline:2px solid ${palette.blue};outline-offset:2px}.app-gline{flex:1 1 auto;height:1px;margin-top:32px}@media(max-width:640px){.app-factory{padding-left:14px!important;padding-right:14px!important}.app-gcell{width:66px!important}.app-gcirc{width:46px!important;height:46px!important}.app-gline{margin-top:22px}.app-glabel{font-size:11.5px!important}}`;
  return <section className="app-factory" aria-labelledby="factory" style={{ color: palette.navy, padding: "28px 24px 48px", background: palette.background, minWidth: 0, overflowWrap: "anywhere" }}><style>{css}</style><h2 id="factory" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{t.factoryTitle}</h2>
    <div className="app-factory-top">
      <div style={{ ...card, flex: "1 1 320px", maxWidth: 360, display: "flex", flexDirection: "column", gap: 14 }} data-testid="gate-prune" data-status={state.pruningPassed ? "passed" : "pending"}><InputGate factory={factory} /><ClassifyGate factory={factory} /></div>
      <div style={{ ...card, flex: "999 1 520px", padding: "28px 24px", display: "flex", flexDirection: "column", justifyContent: "center" }}><h3 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{t.gatesTitle}</h3><div style={{ display: "flex", alignItems: "flex-start", marginBottom: 20 }}>{t.gates.map((label, index) => <div key={label} style={{ display: "flex", alignItems: "flex-start", flex: index > 0 ? "1 1 0" : "0 0 auto" }}>{index > 0 && <div className="app-gline" style={{ background: passed[index] || passed[index - 1] ? palette.green : palette.border }} />}<div className="app-gcell" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: 104 }}><div className="app-gcirc" style={{ width: 64, height: 64, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", background: passed[index] ? palette.green : palette.white, color: passed[index] ? palette.white : palette.mutedLight, border: `1px solid ${passed[index] ? palette.green : palette.border}` }}><GateIcon index={(index + 1) as 1 | 2 | 3 | 4} /></div><span className="app-glabel" style={{ fontSize: 13, fontWeight: 600, textAlign: "center" }}>{label}</span><span style={{ fontFamily: MONO, fontSize: 12, color: passed[index] ? palette.green : palette.muted }}>{passed[index] ? "✓" : "—"}</span></div></div>)}</div><PackGate factory={factory} ready={ready} publish={publish} /></div>
      <div style={{ flex: "1 1 280px", maxWidth: 320, display: "flex" }}>{factory.state.draft ? <div style={{ ...card, flex: "1 1 auto", background: palette.navy, color: palette.white, borderColor: palette.navy, padding: 22, display: "flex", flexDirection: "column", gap: 14 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: palette.mint }}><Brain color={palette.mint} />{t.expertBrain}</span><strong style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{factory.state.draft.title}</strong><span>{fill(t.pageCount, { n: factory.state.draft.nodes.length })}</span></div> : <div style={{ flex: "1 1 auto", border: `1px dashed ${palette.borderStrong}`, borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, color: palette.mutedLight, minHeight: 240, padding: 16, textAlign: "center" }}><Brain /><span style={{ fontSize: 13, color: palette.muted }}>{t.expertBrain}</span><span style={{ fontSize: 12, color: palette.muted }}>{t.packPlaceholder}</span></div>}</div>
    </div>
    <div style={{ marginTop: 20 }}><FactoryResults>
      <div style={{ ...card, opacity: state.distilled ? 1 : 0.35 }} data-testid="gate-distill" data-status={state.distillationCheck?.passed ? "passed" : "pending"}><h3>{t.distillTitle}</h3>{state.distilled ? <>{!!state.distilled.fallbackCandidates?.length && <p>{t.fallbackNote}</p>}{fields.map((field) => { const entries = state.distilled!.fields[field]; const candidates = state.distilled!.fallbackCandidates?.filter(candidate => (candidate.field ?? "symptom") === field) ?? []; return <div key={field}><label style={{ display: "block" }}>{fieldLabels[field]}<textarea data-testid={`distill-${field}`} placeholder={getDict(factory.lang).distillEmpty} value={entries.map(entry => entry.text).join("\n")} onChange={(event) => dispatch({ type: "distill-field", field, entries: [{ text: event.target.value, sourceId: entries[0]?.sourceId ?? state.distilled!.sourceIds[0] ?? "" }] })} /><small>{entries.map(entry => entry.sourceId).join(", ")}</small></label>{candidates.length > 0 && <div data-testid={field === "symptom" ? "distill-fallback-candidates" : `distill-fallback-${field}`}><ul>{candidates.map((candidate, index) => <li key={`${candidate.sourceId}-${index}`}><p>{candidate.text}</p><small>{t.source} {candidate.sourceId} · {t.confidence} {candidate.confidence}</small><br /><button type="button" onClick={() => dispatch({ type: "distill-field", field, entries: [{ text: candidate.text, sourceId: candidate.sourceId }] })}>{fill(t.useAs, { field: fieldLabels[field] })}</button></li>)}</ul></div>}</div>; })}<label>{t.searchTerms}<textarea value={state.distilled.errorSignatures.join("\n")} onChange={(event) => dispatch({ type: "signatures", values: event.target.value.split("\n").filter(Boolean) })} /></label></> : <p>{t.afterCompile}</p>}</div>
      <div style={{ ...card, opacity: state.scrub ? 1 : 0.35 }} data-testid="gate-scrub" data-status={state.scrub?.confirmed && state.scrub.result.remaining === 0 ? "passed" : "pending"}><ScrubGate factory={factory} />{!state.scrub && <><h3>{t.scrubTitle}</h3><p>{t.afterCompile}</p></>}</div>
      <div style={{ ...card, opacity: state.distilled ? 1 : 0.35 }} data-testid="gate-evaluation" data-status={evaluation.static?.passed && evaluation.keyword?.passed ? "passed" : "pending"}><h3>{t.evalTitle}</h3>{state.distilled && <><label>{t.problem}<textarea data-testid="evaluation-problem" value={evaluation.problem} onChange={(event) => updateEvaluation({ problem: event.target.value })} /></label><label>{t.testNames}<textarea value={evaluation.testNames.join("\n")} onChange={(event) => updateEvaluation({ testNames: event.target.value.split("\n") })} /></label><label>{t.testCode}<textarea value={evaluation.testCode.join("\n")} onChange={(event) => updateEvaluation({ testCode: event.target.value.split("\n") })} /></label><label>{t.keywords}<input data-testid="evaluation-keywords" value={evaluation.keywords.join(", ")} onChange={(event) => updateEvaluation({ keywords: event.target.value.split(",").map(v => v.trim()).filter(Boolean) })} /></label><p data-testid="evaluation-stage-0" data-status={evaluation.static?.passed ? "passed" : "pending"}>{t.staticCheck} {evaluation.static?.passed ? "✓" : t.pending}</p><p data-testid="evaluation-stage-1" data-status={evaluation.keyword?.passed ? "passed" : "pending"}>{t.keywordCheck} {evaluation.keyword?.passed ? "✓" : t.pending}</p></>}</div>
    </FactoryResults></div>
  </section>;
}
