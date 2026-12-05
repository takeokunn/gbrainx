import { useMemo, useReducer, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { parse, previewPackRedactions, scrub, type DistilledField, type PackRedaction } from "../../packages/core/src/index";
import { buildFactoryPackInput, createFactoryPack, factoryReducer, initialFactoryState, isPending, reviewCounts, type ReviewScope } from "./factory-state";
import { EvaluationFeedback } from "./evaluation-feedback";
import { readImportEntries, readImportFiles, type ImportProgress } from "../../packages/web/src/import-input";
import { ScrollList } from "./scroll-list";
import { getDict } from "../demo/i18n";
import { palette } from "../demo/palette";
import { fill, getT, type Lang } from "./i18n";
import { Brain, factoryPanelStyle, FactoryResults, GateIcon } from "../demo/factory-view";

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const card = { ...factoryPanelStyle, padding: 20, minWidth: 0, overflowY: "auto" } as const;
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
  // Once something is loaded the drop area collapses to a compact row; the pickers stay so a folder can be chosen again.
  const loaded = factory.state.pages.length > 0;
  const sampleButton = loaded
    ? <button type="button" className="app-tag" disabled={factory.importing} onClick={() => factory.load(sample)}><span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: palette.green }} />{t.trySample}</button>
    : <button type="button" disabled={factory.importing} style={{ ...button, fontWeight: 600, fontSize: 14 }} onClick={() => factory.load(sample)}>{t.trySample}</button>;
  return <>
    <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.memTitle}</h2>
    <div className={loaded ? "app-drop-loaded" : "app-drop"} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { if (!factory.importing) void factory.drop(event); else event.preventDefault(); }}>
      {!loaded && <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>}
      <div className="app-pick-row">
        {loaded && sampleButton}
        <PickButton label={t.selectFolder} directory disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
        <PickButton label={t.selectFiles} disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
      </div>
      {!loaded && <p style={{ margin: 0, fontSize: 13, color: palette.muted, textAlign: "center" }}>{t.dropHint}</p>}
    </div>
    {!loaded && sampleButton}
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
  return <ReviewPanel factory={factory} t={t} />;
}

const smallButton = { background: palette.white, color: palette.navy, border: `1.5px solid ${palette.navy}`, borderRadius: 999, padding: "6px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600 } as const;
// Beyond this many undecided paragraphs the one-by-one list is folded so the bulk actions come first.
const FOLD_AT = 20;

function ReviewPanel({ factory, t }: { factory: Factory; t: ReturnType<typeof getT> }) {
  const { state, dispatch } = factory;
  const counts = useMemo(() => reviewCounts(state.paragraphs), [state.paragraphs]);
  const groups = useMemo(() => {
    const pages = new Map<string, number>();
    const reasons = new Map<string, number>();
    for (const paragraph of state.paragraphs) {
      if (!isPending(paragraph)) continue;
      pages.set(paragraph.pageId, (pages.get(paragraph.pageId) ?? 0) + 1);
      reasons.set(paragraph.reason, (reasons.get(paragraph.reason) ?? 0) + 1);
    }
    return { pages: [...pages], reasons: [...reasons] };
  }, [state.paragraphs]);
  // Undecided paragraphs first so the current one is always at the top of the scroll area.
  const ordered = useMemo(() => [...state.paragraphs.filter(isPending), ...state.paragraphs.filter((paragraph) => !isPending(paragraph))], [state.paragraphs]);
  const folded = counts.pending > FOLD_AT;
  const bulk = (scope: ReviewScope, keep: boolean) => dispatch({ type: "bulk-review", scope, keep });
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey || target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key !== "k" && key !== "d") return;
    const current = state.paragraphs.find(isPending);
    if (!current) return;
    event.preventDefault();
    dispatch({ type: "review", id: current.id, keep: key === "k" });
  }
  const groupRow = (label: string, n: number, scope: ReviewScope) => <div key={label} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, borderBottom: `1px solid ${palette.border}`, padding: "6px 10px" }}><span style={{ flex: "1 1 120px", minWidth: 0 }}>{label} · {fill(t.pendingIn, { n })}</span><button type="button" style={smallButton} onClick={() => bulk(scope, true)}>{t.keep}</button><button type="button" style={smallButton} onClick={() => bulk(scope, false)}>{t.drop}</button></div>;
  return <div data-testid="review-panel" onKeyDown={onKeyDown}>
    <h3>{t.paraTitle}</h3>
    <div style={{ border: `1px solid ${palette.border}`, borderRadius: 12, background: palette.background, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
      <strong style={{ fontSize: 13 }}>{t.bulkTitle}</strong>
      <p data-testid="review-counts" role="status" style={{ margin: 0 }}>{fill(t.reviewCounts, { pending: counts.pending, kept: counts.kept, dropped: counts.dropped })}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" data-testid="keep-all" style={{ ...button, padding: "8px 16px", fontSize: 13 }} disabled={!counts.pending} onClick={() => bulk({ by: "all" }, true)}>{t.keepAll}</button>
        <button type="button" data-testid="drop-all" style={{ ...smallButton, padding: "8px 16px" }} disabled={!counts.pending} onClick={() => bulk({ by: "all" }, false)}>{t.dropAll}</button>
        {state.undoParagraphs && <button type="button" data-testid="undo-bulk" style={{ ...smallButton, padding: "8px 16px" }} onClick={() => dispatch({ type: "undo-bulk" })}>{t.undoBulk}</button>}
      </div>
      <small style={{ color: palette.muted }}>{t.bulkExcludeNote} {t.bulkScrubNote}</small>
      {counts.pending > 0 && <>
        <details data-testid="review-by-page"><summary style={{ cursor: "pointer", fontWeight: 600 }}>{t.byPage}</summary><ScrollList lang={factory.lang} label={t.byPage} items={groups.pages} render={([pageId, n]) => groupRow(pageId, n, { by: "page", pageId })} /></details>
        <details data-testid="review-by-reason"><summary style={{ cursor: "pointer", fontWeight: 600 }}>{t.byReason}</summary><ScrollList lang={factory.lang} label={t.byReason} items={groups.reasons} render={([reason, n]) => groupRow(reason, n, { by: "reason", reason })} /></details>
      </>}
    </div>
    <details open={!folded} style={{ marginTop: 10 }} data-testid="review-each">
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>{fill(t.reviewEach, { n: counts.pending })}</summary>
      <small style={{ color: palette.muted }}>{counts.pending ? t.reviewKeys : t.reviewDone}</small>
      <ScrollList lang={factory.lang} label={t.paraTitle} items={ordered} render={(paragraph) => { const pending = isPending(paragraph); const current = pending && paragraph.id === state.paragraphs.find(isPending)?.id; return <div key={paragraph.id} data-testid={`paragraph-${paragraph.id}`} data-current={current || undefined} style={{ border: `${current ? 2 : 1}px solid ${current ? palette.blue : palette.border}`, borderRadius: 10, padding: 10, marginTop: 8 }}><div data-testid={pending ? "paragraph-review-pending" : undefined}><code>{paragraph.id}</code> · {paragraph.reason}{current && <> · <strong>{t.reviewCurrent}</strong></>}<p>{paragraph.markdown}</p><button type="button" aria-pressed={paragraph.keep} onClick={() => dispatch({ type: "review", id: paragraph.id, keep: true })}>{t.keep}</button> <button type="button" aria-pressed={!paragraph.keep} onClick={() => dispatch({ type: "review", id: paragraph.id, keep: false })}>{t.drop}</button></div></div>; }} />
    </details>
    <p>{fill(t.keptCount, { n: state.paragraphs.filter((p) => p.keep).length })}</p>
    <button type="button" style={button} disabled={!state.pruningPassed || !state.paragraphs.some((p) => p.keep)} onClick={() => dispatch({ type: "compile" })}>{t.compile}</button>
    {(counts.pending > 0 || !state.paragraphs.some((p) => p.keep)) && <small data-testid="compile-blocker" style={{ display: "block", marginTop: 6, color: palette.muted }}>{counts.pending > 0 ? fill(t.compilePending, { n: counts.pending }) : t.compileNoneKept}</small>}
  </div>;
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
  return <><h3>{ja ? "秘密情報の除去" : "Redaction review"}</h3>{redactions ? <><p>{ja ? `出品物の伏せ字 ${redactions.length} 件` : `${redactions.length} redactions in the pack`}</p><ScrollList lang={factory.lang} label={getT(factory.lang).redactionList} items={redactions} render={(item, index) => <div key={index}>{item.location === "summary" ? (ja ? "要約" : "Summary") : `${ja ? "ページ" : "Page"} ${item.location.pageId}`} · <code>{item.symbol}</code> · {item.kind} · {item.origin === "ambiguous" ? (ja ? "既存か生成か判別できません" : "Cannot determine whether existing or generated") : item.origin === "existing" ? (ja ? "既存" : "Existing") : (ja ? "生成" : "Generated")}</div>} /></> : <p role="status">{ja ? "パックの入力と検査を完了すると伏せ字を確認できます。現在は確認できません。" : "Complete pack inputs and checks to review redactions. Review is currently unavailable."}</p>}<button type="button" disabled={redactions === null || scrub.result.remaining !== 0 || scrub.confirmed} onClick={() => factory.dispatch({ type: "confirm-scrub" })}>{ja ? "確認した" : "Confirm"}</button>{redactions === null && <small data-testid="confirm-blocker" style={{ marginLeft: 10 }}>{getT(factory.lang).blockedRedactions}</small>}</>;
}

function PackGate({ factory, ready, publish }: { factory: Factory; ready: boolean; publish: () => void }) {
  const { state } = factory;
  if (state.stage < 3) return null;
  const t = getT(factory.lang);
  const { evaluation } = state;
  const blockers: string[] = [];
  if (!state.pruningPassed) blockers.push(t.blockedPruning);
  const isolated = state.distillationCheck?.isolatedPageIds ?? [];
  const emptyFields = state.distilled ? (Object.keys(t.fields) as DistilledField[]).filter((field) => !state.distilled!.fields[field].some((entry) => entry.text.trim())) : [];
  if (isolated.length) blockers.push(fill(t.blockedIsolated, { list: isolated.join(t.listSep) }));
  else if (!state.distillationCheck?.passed) blockers.push(t.blockedDistill);
  // An explicit empty representation lets the Distill check pass, but the effect check still needs the five fields.
  if (emptyFields.length) blockers.push(fill(t.blockedFields, { list: emptyFields.map((field) => t.fields[field]).join(t.listSep) }));
  if (!evaluation.problem.trim()) blockers.push(t.blockedProblem);
  const hasTests = [...evaluation.testNames, ...evaluation.testCode].some((value) => value.trim());
  if (!hasTests) blockers.push(t.blockedTests);
  else if (!evaluation.static?.passed && !isolated.length && !emptyFields.length) blockers.push(t.blockedStatic);
  if (evaluation.keywords.length < 2 || evaluation.keywords.length > 3) blockers.push(t.blockedKeywordCount);
  else if (evaluation.keyword && !evaluation.keyword.passed) blockers.push(fill(t.blockedKeywordMissing, { list: evaluation.keyword.missing.join(t.listSep) }));
  if (!state.scrub?.confirmed) blockers.push(t.blockedConfirm);
  return <>
    <h3>{t.packTitle}</h3>
    {factory.packError && <p role="alert">{factory.packError}</p>}
    <label>{t.packName} <input value={state.title} onChange={(event) => factory.updateField("title", event.target.value)} /></label>
    <label>{t.domain} <input value={state.domain} onChange={(event) => factory.updateField("domain", event.target.value)} /></label>
    <label>{t.signature} <input value={state.signature} onChange={(event) => factory.updateField("signature", event.target.value)} /></label>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      <button type="button" style={button} disabled={blockers.length > 0} onClick={factory.makePack}>{t.makePack}</button>
      {blockers.length > 0 && <ul data-testid="create-pack-blockers" style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: palette.muted }}>{blockers.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
      {isolated.length > 0 && <button type="button" data-testid="blocker-select-connected" style={{ ...smallButton, padding: "8px 16px" }} onClick={() => factory.dispatch({ type: "select-connected" })}>{fill(t.removeIsolatedBtn, { n: isolated.length })}</button>}
    </div>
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
  // The best suggestion for each field that is still empty, preferring one no other field has taken.
  const suggestions: [DistilledField, { text: string; sourceId: string }][] = [];
  if (state.distilled) for (const field of fields) {
    if (state.distilled.fields[field].some((entry) => entry.text.trim())) continue;
    const own = (state.distilled.fallbackCandidates ?? []).filter((candidate) => (candidate.field ?? "symptom") === field);
    const pick = own.find((candidate) => !suggestions.some(([, taken]) => taken.text === candidate.text)) ?? own[0];
    if (pick) suggestions.push([field, pick]);
  }
  const passed = [state.pruningPassed, state.distillationCheck?.passed, state.scrub?.confirmed, state.evaluation.static?.passed && state.evaluation.keyword?.passed].map(Boolean);
  const css = `.app-factory{font-size:14px;line-height:1.5;font-family:"Inter","Noto Sans JP",sans-serif}.app-factory h3{margin:0 0 10px;font-size:14px;font-weight:600}.app-factory-top{display:flex;flex-wrap:wrap;gap:20px;align-items:stretch}.app-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}.app-drop{flex:1 1 auto;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;border:2px dashed ${palette.borderStrong};border-radius:16px;background:${palette.background};color:${palette.navy}}.app-drop-loaded .app-pick{min-height:36px;padding:0 14px}.app-tag{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:7px 11px;border:1px solid ${palette.greenBorder};border-radius:999px;background:${palette.greenPale};color:${palette.greenText};font:12px ${MONO};cursor:pointer}.app-tag:disabled{opacity:.5;cursor:default}.app-pick-row{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.app-drop-loaded .app-pick-row{justify-content:flex-start}.app-factory .app-pick{margin:0;position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 18px;border:1.5px solid ${palette.navy};border-radius:999px;background:${palette.white};color:${palette.navy};font-size:13px;font-weight:700;cursor:pointer}.app-pick:hover:not([data-disabled]){background:${palette.bluePale}}.app-pick:focus-within{outline:2px solid ${palette.blue};outline-offset:2px}.app-pick[data-disabled]{opacity:.5;cursor:default}.app-factory button:focus-visible{outline:2px solid ${palette.blue};outline-offset:2px}.app-gline{flex:1 1 auto;height:1px;margin-top:32px}.app-left>*{flex-shrink:0}.app-factory label{display:block;margin:0 0 12px;font-weight:600;font-size:13px}.app-factory textarea,.app-factory input:not([type]){display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:8px 10px;border:1px solid ${palette.borderStrong};border-radius:10px;background:${palette.white};color:${palette.navy};font:inherit;font-weight:400}.app-factory textarea{min-height:64px;resize:vertical}.app-factory textarea:focus-visible,.app-factory input:not([type]):focus-visible{outline:2px solid ${palette.blue};outline-offset:1px}@media(min-width:1000px) and (min-height:600px){.app-factory{flex:1 1 0;min-height:0;display:flex;flex-direction:column;padding-top:16px!important;padding-bottom:20px!important}.app-factory-top{flex:1 1 0;min-height:0;flex-wrap:nowrap}.app-factory-results{flex:0 0 clamp(150px,24dvh,240px);min-height:0;margin-top:16px!important}.app-factory-results[data-open]{flex-basis:clamp(280px,38dvh,440px)}.app-factory-results .fv-results{height:100%;grid-template-rows:minmax(0,1fr)}}@media(max-width:640px){.app-factory{padding-left:14px!important;padding-right:14px!important}.app-gcell{width:66px!important}.app-gcirc{width:46px!important;height:46px!important}.app-gline{margin-top:22px}.app-glabel{font-size:11.5px!important}}`;
  return <section className="app-factory" aria-labelledby="factory" style={{ color: palette.navy, padding: "28px 24px 48px", background: palette.background, minWidth: 0, overflowWrap: "anywhere" }}><style>{css}</style><h2 id="factory" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{t.factoryTitle}</h2>
    <div className="app-factory-top">
      <div className="app-left" style={{ ...card, flex: "1 1 320px", maxWidth: 360, display: "flex", flexDirection: "column", gap: 14 }} data-testid="gate-prune" data-status={state.pruningPassed ? "passed" : "pending"}><InputGate factory={factory} /><ClassifyGate factory={factory} /></div>
      <div style={{ ...card, flex: "999 1 520px", padding: "28px 24px", display: "flex", flexDirection: "column", justifyContent: "safe center" }}><h3 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{t.gatesTitle}</h3><div style={{ display: "flex", alignItems: "flex-start", marginBottom: 20 }}>{t.gates.map((label, index) => <div key={label} style={{ display: "flex", alignItems: "flex-start", flex: index > 0 ? "1 1 0" : "0 0 auto" }}>{index > 0 && <div className="app-gline" style={{ background: passed[index] || passed[index - 1] ? palette.green : palette.border }} />}<div className="app-gcell" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: 104 }}><div className="app-gcirc" style={{ width: 64, height: 64, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", background: passed[index] ? palette.green : palette.white, color: passed[index] ? palette.white : palette.mutedLight, border: `1px solid ${passed[index] ? palette.green : palette.border}` }}><GateIcon index={(index + 1) as 1 | 2 | 3 | 4} /></div><span className="app-glabel" style={{ fontSize: 13, fontWeight: 600, textAlign: "center" }}>{label}</span><span style={{ fontFamily: MONO, fontSize: 12, color: passed[index] ? palette.green : palette.muted }}>{passed[index] ? "✓" : "—"}</span></div></div>)}</div><PackGate factory={factory} ready={ready} publish={publish} /></div>
      <div style={{ flex: "1 1 280px", maxWidth: 320, display: "flex" }}>{factory.state.draft ? <div style={{ ...card, flex: "1 1 auto", background: palette.navy, color: palette.white, borderColor: palette.navy, padding: 22, display: "flex", flexDirection: "column", gap: 14 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: palette.mint }}><Brain color={palette.mint} />{t.expertBrain}</span><strong style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{factory.state.draft.title}</strong><span>{fill(t.pageCount, { n: factory.state.draft.nodes.length })}</span></div> : <div style={{ flex: "1 1 auto", border: `1px dashed ${palette.borderStrong}`, borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, color: palette.mutedLight, minHeight: 240, padding: 16, textAlign: "center" }}><Brain /><span style={{ fontSize: 13, color: palette.muted }}>{t.expertBrain}</span><span style={{ fontSize: 12, color: palette.muted }}>{t.packPlaceholder}</span></div>}</div>
    </div>
    <div className="app-factory-results" data-open={state.distilled ? "true" : undefined} style={{ marginTop: 20 }}><FactoryResults>
      <div style={{ ...card, opacity: state.distilled ? 1 : 0.35 }} data-testid="gate-distill" data-status={state.distillationCheck?.passed ? "passed" : "pending"}><h3>{t.distillTitle}</h3>{state.distilled ? <>{!!state.distilled.fallbackCandidates?.length && <p>{t.fallbackNote}</p>}{suggestions.length > 0 && <p><button type="button" data-testid="use-all-suggestions" style={smallButton} onClick={() => suggestions.forEach(([field, candidate]) => dispatch({ type: "distill-field", field, entries: [{ text: candidate.text, sourceId: candidate.sourceId }] }))}>{t.useAllSuggestions}</button></p>}{fields.map((field) => { const entries = state.distilled!.fields[field]; const candidates = state.distilled!.fallbackCandidates?.filter(candidate => (candidate.field ?? "symptom") === field) ?? []; return <div key={field}><label style={{ display: "block" }}>{fieldLabels[field]}<textarea data-testid={`distill-${field}`} placeholder={getDict(factory.lang).distillEmpty} value={entries.map(entry => entry.text).join("\n")} onChange={(event) => dispatch({ type: "distill-field", field, entries: [{ text: event.target.value, sourceId: entries[0]?.sourceId ?? state.distilled!.sourceIds[0] ?? "" }] })} /><small>{entries.map(entry => entry.sourceId).join(", ")}</small></label>{candidates.length > 0 && <details data-testid={field === "symptom" ? "distill-fallback-candidates" : `distill-fallback-${field}`} open={field === "symptom"}><summary>{fill(t.suggestions, { n: candidates.length })}</summary><ul>{candidates.map((candidate, index) => <li key={`${candidate.sourceId}-${index}`}><p>{candidate.text}</p><small>{t.source} {candidate.sourceId} · {t.confidence} {candidate.confidence}</small><br /><button type="button" onClick={() => dispatch({ type: "distill-field", field, entries: [{ text: candidate.text, sourceId: candidate.sourceId }] })}>{fill(t.useAs, { field: fieldLabels[field] })}</button></li>)}</ul></details>}</div>; })}<label>{t.searchTerms}<textarea value={state.distilled.errorSignatures.join("\n")} onChange={(event) => dispatch({ type: "signatures", values: event.target.value.split("\n").filter(Boolean) })} /></label></> : <p>{t.afterCompile}</p>}</div>
      <div style={{ ...card, opacity: state.scrub ? 1 : 0.35 }} data-testid="gate-scrub" data-status={state.scrub?.confirmed && state.scrub.result.remaining === 0 ? "passed" : "pending"}><ScrubGate factory={factory} />{!state.scrub && <><h3>{t.scrubTitle}</h3><p>{t.afterCompile}</p></>}</div>
      <div style={{ ...card, opacity: state.distilled ? 1 : 0.35 }} data-testid="gate-evaluation" data-status={evaluation.static?.passed && evaluation.keyword?.passed ? "passed" : "pending"}><h3>{t.evalTitle}</h3>{state.distilled && <><label>{t.problem}<textarea data-testid="evaluation-problem" value={evaluation.problem} onChange={(event) => updateEvaluation({ problem: event.target.value })} /></label><label>{t.testNames}<textarea value={evaluation.testNames.join("\n")} onChange={(event) => updateEvaluation({ testNames: event.target.value.split("\n") })} /></label><label>{t.testCode}<textarea value={evaluation.testCode.join("\n")} onChange={(event) => updateEvaluation({ testCode: event.target.value.split("\n") })} /></label><label>{t.keywords}<input data-testid="evaluation-keywords" value={evaluation.keywords.join(", ")} onChange={(event) => updateEvaluation({ keywords: event.target.value.split(",").map(v => v.trim()).filter(Boolean) })} /></label>{(state.distilled.errorSignatures.length < 3 || state.distilled.errorSignatures.length > 5) && <p data-testid="evaluation-search-terms-hint" role="note">{fill(t.searchTermsNeed, { n: state.distilled.errorSignatures.length })}</p>}<p data-testid="evaluation-stage-0" data-status={evaluation.static?.passed ? "passed" : "pending"}>{t.staticCheck} {evaluation.static?.passed ? "✓" : t.pending}</p><p data-testid="evaluation-stage-1" data-status={evaluation.keyword?.passed ? "passed" : "pending"}>{t.keywordCheck} {evaluation.keyword?.passed ? "✓" : t.pending}</p></>}</div>
    </FactoryResults></div>
  </section>;
}
