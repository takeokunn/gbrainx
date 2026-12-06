import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { resolveLink, type DistilledField, type Pack } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState, isKept, LIST_PRICE_USD, reviewTag, type FactoryState } from "./factory-state";
import { firstBlocker, issueMessage } from "./blockers";
import { FIELDS } from "./pipeline";
import { createFactoryClient, type FactoryClient } from "./factory-client";
import type { ConfirmOutcome, FactoryEvent, Gate, SourceFile } from "./factory-engine";
import { readImportEntries, readImportFiles, type ImportProgress } from "../../packages/web/src/import-input";
import { getDict } from "../demo/i18n";
import { palette } from "../demo/palette";
import { initialState, PACK, type DemoState, type DemoView, type FactoryPhase } from "../demo/model";
import { chipViews, gateViews, resultView } from "../demo/factory/compute";
import {
  AskButtons, ChipLegend, ChipList, FactoryView, ParagraphCard, ParagraphSection, UploadGlyph, uploadBoxStyle,
  type FactoryData, type FactorySlots,
} from "../demo/factory-view";
import { fill, getT, type Lang } from "./i18n";

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const sample = Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" }))
  .map(([name, markdown]) => ({ name, markdown }));

const EDIT_DEBOUNCE_MS = 300;
const CANCELLED = new Error("cancelled");

export function useFactory(setMessage: (message: string) => void, lang: Lang = "en", existingIds: string[] = []) {
  const t = getT(lang);
  const [state, setState] = useState<FactoryState>(initialFactoryState);
  const [gate, setGate] = useState<Gate>(0);
  const [loadError, setLoadError] = useState("");
  const [packError, setPackError] = useState("");
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [importing, setImporting] = useState(false);
  // The state shown here is a view of the one the pipeline holds, in a worker where there is one. Handlers read the
  // latest view here, and the author's choices and edits stay owned by this side so a late view never undoes them.
  const latest = useRef(state);
  const gateRef = useRef<Gate>(0);
  const importId = useRef(0);
  const requestId = useRef(0);
  const requests = useRef(new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>());
  const clientRef = useRef<FactoryClient | undefined>(undefined);
  const events = useRef<(event: FactoryEvent) => void>(() => undefined);
  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editsPending = useRef(false);

  function commit(next: FactoryState) { latest.current = next; setState(next); }
  function showView(view: FactoryState) { commit({ ...view, choices: latest.current.choices, edits: latest.current.edits }); }
  function moveTo(next: Gate) { gateRef.current = next; setGate(next); }
  function settle<T>(id: number, outcome: { value: T } | { error: Error }) {
    const request = requests.current.get(id);
    requests.current.delete(id);
    if (!request) return;
    if ("error" in outcome) request.reject(outcome.error);
    else request.resolve(outcome.value as never);
  }
  events.current = (event) => {
    switch (event.type) {
      case "loaded": commit(event.view); settle(event.id, { value: event.pages }); return;
      case "rejected": settle(event.id, { error: new Error(t.noMarkdown) }); return;
      case "gate": moveTo(event.gate); return;
      case "view": showView(event.view); return;
      case "confirmed": showView(event.view); settle(event.id, { value: event.outcome }); return;
    }
  };
  const client = () => clientRef.current ??= createFactoryClient((event) => events.current(event));
  const request = <T,>(send: (id: number) => void) => new Promise<T>((resolve, reject) => {
    const id = ++requestId.current;
    requests.current.set(id, { resolve, reject });
    send(id);
  });
  function stopRun() {
    for (const id of requests.current.keys()) settle(id, { error: CANCELLED });
    clientRef.current?.cancel();
  }
  useEffect(() => () => { clearTimeout(editTimer.current); clientRef.current?.dispose(); clientRef.current = undefined; }, []);

  function reset() {
    importId.current++;
    stopRun();
    clearTimeout(editTimer.current);
    editsPending.current = false;
    setImporting(false);
    setImportProgress(null);
    setLoadError("");
    setPackError("");
    moveTo(0);
    commit(initialFactoryState);
  }
  async function load(source: SourceFile[]) {
    clearTimeout(editTimer.current);
    editsPending.current = false;
    setLoadError("");
    setPackError("");
    // A run still in progress belongs to the brain being replaced.
    if (gateRef.current !== 0 && gateRef.current !== 5) stopRun();
    const pages = await request<number>((id) => client().send({ type: "load", id, source })).catch((error) => { if (error === CANCELLED) return 0; throw error; });
    if (!pages) return;
    setMessage(fill(t.loaded, { n: pages }));
  }
  async function loadImport(read: (onProgress: (progress: ImportProgress) => void) => ReturnType<typeof readImportFiles>) {
    const mine = ++importId.current;
    setImporting(true);
    setLoadError("");
    try {
      const result = await read((progress) => { if (mine === importId.current) setImportProgress(progress); });
      if (mine !== importId.current) return;
      setImportProgress(result.progress);
      await load(result.files);
    } catch (error) { if (mine === importId.current) setLoadError(error instanceof Error ? error.message : t.loadFailed); }
    finally { if (mine === importId.current) setImporting(false); }
  }
  async function loadSelected(files: File[]) {
    await loadImport((onProgress) => readImportFiles(files, onProgress));
  }
  async function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const items = Array.from(event.dataTransfer.items);
    const entries = items.map((item) => typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null).filter((entry): entry is FileSystemEntry => entry !== null);
    const files = Array.from(event.dataTransfer.files);
    await loadImport((onProgress) => entries.length ? readImportEntries(entries, onProgress) : readImportFiles(files, onProgress));
  }

  // Keep or drop paragraphs; gates 2 to 4 run again on their own.
  function choose(ids: string[], keep: boolean) {
    if (gateRef.current !== 5 || !ids.length) return;
    flushEdits();
    const choices = { ...latest.current.choices };
    for (const id of ids) choices[id] = keep;
    commit({ ...latest.current, choices });
    moveTo(2);
    client().send({ type: "choose", ids, keep });
  }
  function flushEdits() {
    clearTimeout(editTimer.current);
    if (!editsPending.current) return;
    editsPending.current = false;
    client().send({ type: "flush" });
  }
  function scheduleEdit() {
    editsPending.current = true;
    clearTimeout(editTimer.current);
    editTimer.current = setTimeout(flushEdits, EDIT_DEBOUNCE_MS);
  }
  function editField(field: DistilledField, text: string) {
    const current = latest.current;
    const sourceId = current.edits.fields[field]?.sourceId ?? current.distilled?.fields[field][0]?.sourceId ?? current.distilled?.sourceIds[0] ?? "";
    commit(factoryReducer(current, { type: "edit-field", field, text, sourceId }));
    client().send({ type: "edit-field", field, text, sourceId });
    scheduleEdit();
  }
  function editSignatures(text: string) {
    commit(factoryReducer(latest.current, { type: "edit-signatures", text }));
    client().send({ type: "edit-signatures", text });
    scheduleEdit();
  }

  // The human final check: confirm the redactions, then make the pack where the state lives; it still refuses anything that holds a secret.
  async function confirm(): Promise<Pack | null> {
    flushEdits();
    setPackError("");
    const outcome = await request<ConfirmOutcome>((id) => client().send({ type: "confirm", id, existingIds, now: new Date().toISOString() })).catch((error) => { if (error === CANCELLED) return null; throw error; });
    if (!outcome) return null;
    if (outcome.ok) return outcome.draft;
    setPackError(outcome.reason === "scrub" ? t.blockedScrub
      : outcome.reason === "issues" ? (outcome.issues.map((issue) => issueMessage(issue, lang)).find(Boolean) ?? t.packFailed)
        : outcome.reason === "message" ? (outcome.message || t.packFailed) : t.packFailed);
    return null;
  }

  const blocker = useMemo(() => firstBlocker(state, t, lang), [state, t, lang]);
  return { state, lang, gate, blocker, loadError, packError, importProgress, importing, reset, load, loadSelected, drop, choose, editField, editSignatures, confirm };
}

type Factory = ReturnType<typeof useFactory>;

function PickButton({ label, disabled, directory, onFiles }: { label: string; disabled: boolean; directory?: boolean; onFiles: (files: File[]) => void }) {
  return <label className="app-pick" data-disabled={disabled || undefined}>
    <input
      className="app-vh"
      type="file"
      multiple
      disabled={disabled}
      aria-label={label}
      accept={directory ? undefined : ".md,.markdown,text/markdown"}
      ref={(element) => { if (directory) element?.setAttribute("webkitdirectory", ""); }}
      onChange={(event) => { const input = event.currentTarget; const files = Array.from(input.files ?? []); input.value = ""; onFiles(files); }}
    />
    {label}
  </label>;
}

// Step 1: the whole panel is the drop area, and it holds the three ways to load.
function UploadBox({ factory }: { factory: Factory }) {
  const t = getT(factory.lang);
  const dt = getDict(factory.lang);
  return <div
    className="fv-chip"
    data-testid="upload-box"
    onDragOver={(event) => event.preventDefault()}
    onDrop={(event) => { if (!factory.importing) void factory.drop(event); else event.preventDefault(); }}
    style={{ ...uploadBoxStyle, cursor: "default", padding: 16, textAlign: "center" }}
  >
    <UploadGlyph />
    {dt.upload}
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
      <PickButton label={t.selectFolder} directory disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
      <PickButton label={t.selectFiles} disabled={factory.importing} onFiles={(files) => { void factory.loadSelected(files); }} />
      <button type="button" className="fv-btn app-solid" disabled={factory.importing} onClick={() => factory.load(sample)}>{t.trySample}</button>
    </div>
    <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 400, color: palette.muted }}>{t.dropHint}</span>
    {factory.importing && factory.importProgress && <span role="status" data-testid="upload-progress" style={{ fontSize: 12, fontWeight: 400, color: palette.muted }}>{t.importing} {fill(t.scanProgress, { scanned: factory.importProgress.scanned, loaded: factory.importProgress.loaded })}</span>}
    {factory.loadError && <span role="alert" data-testid="load-error" style={{ fontSize: 13, color: palette.redText }}>{factory.loadError}</span>}
  </div>;
}

const CHIP_CAP = 40;
const CARD_STEP = 20;

function ImportSummary({ progress, t }: { progress: ImportProgress; t: ReturnType<typeof getT> }) {
  return <div data-testid="upload-summary" style={{ borderTop: `1px solid ${palette.border}`, paddingTop: 12, fontSize: 11.5, color: palette.muted, lineHeight: 1.6 }}>
    <div>{t.uploadLoaded} <span data-testid="upload-loaded">{progress.loaded}</span>{t.countUnit} · {fill(t.scanProgress, { scanned: progress.scanned, loaded: progress.loaded })}</div>
    <div>{t.excludedLead} {t.exExt} <span data-testid="upload-excluded-extension">{progress.excludedExtension}</span>{t.countUnit}{t.listSep}{t.exPath} <span data-testid="upload-excluded-path">{progress.excludedPath}</span>{t.countUnit}{t.listSep}{t.exLarge} <span data-testid="upload-too-large">{progress.tooLarge}</span>{t.countUnit}{t.listSep}{t.exUnreadable} <span data-testid="upload-unreadable">{progress.unreadable}</span>{t.countUnit}{t.listSep}{t.exDup} <span data-testid="upload-duplicate">{progress.duplicate}</span>{t.countUnit}{t.listSep}{t.exLimit} <span data-testid="upload-over-limit">{progress.overLimit}</span>{t.countUnit}</div>
  </div>;
}

// A long list scrolls inside the card so the gates stay in view; while it scrolls, the box itself takes focus so the keyboard can scroll it.
function ChipScroll({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const measure = () => { const element = box.current; if (element) setScrolls(element.scrollHeight > element.clientHeight); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });
  return <div ref={box} className="app-chips" data-testid="chip-scroll" role="region" aria-label={label} tabIndex={scrolls ? 0 : undefined}>{children}</div>;
}

function MemoryBody({ factory, chips, onStartOver }: { factory: Factory; chips: ReturnType<typeof chipViews>; onStartOver: () => void }) {
  const { state, gate } = factory;
  const t = getT(factory.lang);
  const dt = getDict(factory.lang);
  const [cardLimit, setCardLimit] = useState(CARD_STEP);
  const busy = gate !== 5;
  // The cards appear once the first run has finished; a later re-run only disables them.
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (gate === 5) setSeen(true); }, [gate]);
  const asks = useMemo(() => state.paragraphs.filter((paragraph) => paragraph.confidence < 0.7), [state.paragraphs]);
  // The recommendation already counts as a decision; a click records the author's own.
  const chosen = asks.filter((paragraph) => state.choices[paragraph.id] !== undefined).length;
  const droppedAuto = useMemo(() => state.paragraphs.filter((paragraph) => !paragraph.keep && paragraph.confidence >= 0.7).length, [state.paragraphs]);
  // A left-out paragraph on a page with no link to or from a kept page would be dropped again as isolated.
  const keptIds = useMemo(() => new Set(state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.pageId)), [state.paragraphs]);
  const wouldBeIsolated = (pageId: string) => {
    if (keptIds.has(pageId)) return false;
    const ids = state.pages.map((page) => page.id);
    const linked = (from: string, to: string) => (state.pages.find((page) => page.id === from)?.links ?? []).some((target) => resolveLink(target, ids) === to);
    return ![...keptIds].some((kept) => linked(pageId, kept) || linked(kept, pageId));
  };
  const pageParagraphs = (pageId: string) => state.paragraphs.filter((paragraph) => paragraph.pageId === pageId && paragraph.class === "expertise").map((paragraph) => paragraph.id);
  return <>
    <ChipScroll label={t.chipsLabel}>
      <ChipList chips={chips.slice(0, CHIP_CAP)} busy={busy} label={(chip) => fill(chip.keep ? dt.prune : dt.keepIt, { id: chip.id })} onToggle={(id) => factory.choose(pageParagraphs(id), !chips.find((chip) => chip.id === id)!.keep)} />
    </ChipScroll>
    {chips.length > CHIP_CAP && <span style={{ fontFamily: MONO, fontSize: 12, color: palette.muted }}>{fill(t.moreChips, { n: chips.length - CHIP_CAP })}</span>}
    <ChipLegend t={dt} />
    {state.paragraphs.length > 0 && (seen || !busy) && <ParagraphSection title={dt.paraTitle} status={fill(t.reviewSummary, { n: asks.length - chosen, m: chosen })} statusColor={palette.greenText}>
      {droppedAuto > 0 && <span style={{ fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>{fill(t.autoDropped, { n: droppedAuto })}</span>}
      {asks.slice(0, cardLimit).map((paragraph) => {
        const wanted = isKept(paragraph, state.choices);
        const tag = reviewTag(paragraph, state.choices, gate === 5);
        const excerpt = paragraph.markdown.replace(/^#{1,6}\s+/gm, "").replace(/\s+/g, " ").slice(0, 120);
        return <div key={paragraph.id} data-testid={`paragraph-${paragraph.id}`}>
          <ParagraphCard
            id={paragraph.id}
            tag={{ recKeep: t.recKeep, recDrop: t.recDrop, keepOk: dt.tagKeepOk, dropOk: dt.tagDropOk, keptIsolated: t.tagKeptIsolated }[tag]}
            kind={wanted && tag !== "keptIsolated" ? "keep" : "drop"}
            reason={<>{t.askReason}<br />“{excerpt}”{wanted && !paragraph.keep && gate === 5 && <><br /><span className="app-phrase">{t.isolatedNote}</span></>}{!wanted && gate === 5 && wouldBeIsolated(paragraph.pageId) && <><br /><span className="app-phrase">{t.keepNoEffect}</span></>}</>}
            controls={<AskButtons t={dt} disabled={busy} selected={wanted ? "keep" : "drop"} onKeep={() => factory.choose([paragraph.id], true)} onDrop={() => factory.choose([paragraph.id], false)} />}
          />
        </div>;
      })}
      {asks.length > cardLimit && <button type="button" className="fv-chip" onClick={() => setCardLimit((limit) => limit + CARD_STEP)} style={{ minHeight: 34, border: `1px solid ${palette.border}`, background: palette.white, color: palette.navy, borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{fill(t.showMoreCards, { n: Math.min(CARD_STEP, asks.length - cardLimit) })}</button>}
    </ParagraphSection>}
    {factory.importProgress && !factory.importing && <ImportSummary progress={factory.importProgress} t={t} />}
    <button type="button" className="fv-chip" data-testid="start-over" onClick={onStartOver} style={{ alignSelf: "flex-start", minHeight: 34, padding: "0 14px", border: `1px solid ${palette.border}`, background: palette.white, color: palette.navy, borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{t.startOver}</button>
  </>;
}

const textarea = { display: "block", width: "100%", boxSizing: "border-box", minHeight: 52, fieldSizing: "content", padding: "8px 10px", border: `1px solid ${palette.borderStrong}`, borderRadius: 10, background: palette.white, color: palette.navy, font: "inherit", fontSize: 13, fontWeight: 400, resize: "vertical" } as const;

function DistillBody({ factory }: { factory: Factory }) {
  const { state, gate } = factory;
  const t = getT(factory.lang);
  const dt = getDict(factory.lang);
  const distilled = state.distilled!;
  const readOnly = gate !== 5;
  const label = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, fontWeight: 600 } as const;
  return <>
    <span style={{ fontSize: 12, color: palette.muted }}>{t.editHint}</span>
    {FIELDS.map((field) => {
      const entries = distilled.fields[field];
      return <label key={field} style={label}>
        {t.fields[field]}
        <textarea data-testid={`distill-${field}`} readOnly={readOnly} placeholder={dt.distillEmpty} value={state.edits.fields[field]?.text ?? entries.map((entry) => entry.text).join("\n")} onChange={(event) => factory.editField(field, event.target.value)} style={textarea} />
        <code style={{ fontSize: 11.5, fontWeight: 600, color: "#1E5AA8" }}>{[...new Set(entries.map((entry) => entry.sourceId))].join(", ") || "—"}</code>
      </label>;
    })}
    <label style={label}>
      {t.searchTerms}
      <textarea data-testid="distill-search-terms" readOnly={readOnly} value={state.edits.signatures ?? distilled.errorSignatures.join("\n")} onChange={(event) => factory.editSignatures(event.target.value)} style={textarea} />
    </label>
  </>;
}

const maskSecret = (kind: string, value: string) => kind !== "NAME" && value.length > 12 ? `${value.slice(0, 12)}…` : value;
const ROWS_SHOWN = 8;

function ScrubBody({ state, lang }: { state: FactoryState; lang: Lang }) {
  const t = getT(lang);
  const dt = getDict(lang);
  const rows = state.preview?.rows ?? [];
  const total = state.preview?.rowTotal ?? 0;
  const layers = [dt.scrubLayers[0], ...(state.scrub!.dictionary.terms.length || rows.some((row) => row.kind === "NAME") ? [dt.scrubLayers[1]] : []), `${dt.scrubLayers[3]} · ${t.atPublish}`];
  return <>
    {rows.length === 0 && <div>{t.scrubNone}</div>}
    {rows.slice(0, ROWS_SHOWN).map((row) => <div key={`${row.after}-${row.before}`}><span style={{ color: palette.redText, textDecoration: "line-through" }}>{maskSecret(row.kind, row.before)}</span>{" → "}<span>{row.after}</span></div>)}
    {total > ROWS_SHOWN && <div style={{ color: palette.muted }}>{fill(t.moreChips, { n: total - ROWS_SHOWN })}</div>}
    <div>{layers.map((layer) => <span key={layer} style={{ display: "inline-block", padding: 4, background: palette.bluePale, borderRadius: 6, marginRight: 4 }}>{layer}</span>)}</div>
    <div data-testid="scrub-names-note" style={{ fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>{t.scrubNamesNote}</div>
  </>;
}

function EvalBody({ state, lang }: { state: FactoryState; lang: Lang }) {
  const t = getT(lang);
  const dt = getDict(lang);
  const result = state.evaluation.static;
  const failed = result ? (Object.keys(t.evalFlags) as (keyof typeof t.evalFlags)[]).filter((flag) => !result[flag]).map((flag) => t.evalFlags[flag]) : [];
  const keywords = state.evaluation.keyword;
  return <>
    <div data-testid="evaluation-stage-0" data-status={result?.passed ? "passed" : "pending"}><strong>{result?.passed ? "✓ " : ""}{dt.evalStages[0][0]}</strong> · {result?.passed ? dt.evalStages[0][1] : fill(t.evalStaticFail, { list: failed.join(t.listSep) })}</div>
    <div data-testid="evaluation-stage-1" data-status={keywords?.passed ? "passed" : "pending"}><strong>{keywords?.passed ? "✓ " : ""}{dt.evalStages[1][0]}</strong> · {state.evaluation.keywords.join(" · ")}</div>
  </>;
}

export function FactoryScreen({ factory, ready, publish, onStartOver }: { factory: Factory; ready: boolean; publish: (draft: Pack) => void; onStartOver: () => void }) {
  const { state, gate, blocker } = factory;
  const t = getT(factory.lang);
  const dt = getDict(factory.lang);
  const loaded = state.pages.length > 0;
  const finished = gate === 5;
  const chips = useMemo(() => {
    const kept = new Set(state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.pageId));
    // Kept pages first, then the left-out ones shortest first, so the pruned chips wrap several to a row as in /demo.
    const pages = state.pages.map((page) => ({ id: page.id, expertise: kept.has(page.id) })).sort((a, b) => Number(b.expertise) - Number(a.expertise) || (a.expertise ? 0 : a.id.length - b.id.length) || a.id.localeCompare(b.id));
    return chipViews({ ...initialState(factory.lang), keep: Object.fromEntries(pages.map((page) => [page.id, page.expertise])) }, pages);
  }, [state.pages, state.paragraphs, factory.lang]);
  const keptPages = chips.filter((chip) => chip.keep).length;
  const shell: DemoState = { ...initialState(factory.lang), loaded, review: "keep", fPhase: gate as FactoryPhase };
  const noop = () => {};
  const view: DemoView = { state: shell, t: dt, actions: { setLang: noop, setView: noop, restart: noop, upload: noop, reviewParagraph: noop, toggleKeep: noop, compile: noop, publish: noop, play: noop, importPack: noop, resetAgent: noop } };

  const idle = gateViews({ ...shell, fPhase: 0 }, dt);
  // The same list the Secrets removed card shows, so the gate, the pack line and the rows agree.
  const redacted = state.preview?.rowTotal ?? 0;
  const stats = [fill(dt.stats[0], { n: keptPages }), dt.stats[1], fill(t.removedN, { n: redacted }), dt.stats[3]];
  const gates = gateViews(shell, dt).map((item, index) => {
    if (finished && blocker && blocker.gate <= item.index) {
      return blocker.gate === item.index ? { ...idle[index], stat: t.gateFailed, statColor: palette.redText } : idle[index];
    }
    return item.status === "passed" ? { ...item, stat: stats[index] } : item;
  });
  const data: FactoryData = {
    pack: PACK, chips, gates, keptLabel: fill(t.keptOf, { n: keptPages, m: chips.length }),
    packLift: "", packScrub: "", scrubMeta: dt.scrubMeta, distilled: dt.dist, evalStages: dt.evalStages, scrubLayers: dt.scrubLayers,
    results: resultView(gate as FactoryPhase),
  };

  const slots: FactorySlots = { centerClassName: "app-center" };
  slots.button = !loaded
    ? { label: t.hintUpload, disabled: true, opacity: 0.6 }
    : finished ? { label: blocker ? t.gateFailed : t.doneLabel, disabled: true, opacity: blocker ? 1 : 0.55 }
      : { label: fill(t.runningN, { n: gate }), disabled: true, opacity: 0.6 };
  if (!loaded) slots.leftBody = <UploadBox factory={factory} />;
  else slots.leftBody = <MemoryBody factory={factory} chips={chips} onStartOver={onStartOver} />;
  if (loaded && finished) {
    const kept = state.pages.filter((page) => page.keep);
    const cited = state.distilled ? FIELDS.reduce((sum, field) => sum + state.distilled!.fields[field].filter((entry) => entry.text.trim()).length, 0) : 0;
    const leftOut = state.paragraphs.filter((paragraph) => !paragraph.keep);
    const keptButIsolated = leftOut.filter((paragraph) => state.choices[paragraph.id] === true).length;
    const leftOutLine = keptButIsolated > 0 ? fill(t.packLeftOutLinked, { n: leftOut.length, k: keptButIsolated }) : fill(t.packLeftOut, { n: leftOut.length });
    slots.pack = {
      title: state.title,
      lines: [fill(t.packPagesLine, { n: kept.length, m: cited }), fill(t.packRedactLine, { n: redacted }), leftOutLine],
      price: `$${LIST_PRICE_USD.toFixed(2)}`,
      unit: dt.perMount,
      buttonLabel: t.confirmPublish,
      disabled: !ready || !!blocker,
      onClick: () => { void factory.confirm().then((draft) => { if (draft) publish(draft); }); },
      note: <small data-testid="pack-note" role={factory.packError ? "alert" : undefined} style={{ fontSize: 12, lineHeight: 1.5, color: palette.textOnNavy }}>{factory.packError || (blocker ? fill(t.whyBlocked, { reason: blocker.text }) : t.finalCheck)}</small>,
    };
  }
  slots.results = {};
  if (state.distilled) slots.results.distill = { meta: fill(t.distMetaReal, { n: FIELDS.filter((field) => state.distilled!.fields[field].some((entry) => entry.text.trim())).length, m: state.distilled.errorSignatures.length }), children: <DistillBody factory={factory} /> };
  if (state.scrub && state.preview) slots.results.scrub = { meta: fill(t.scrubMetaReal, { n: state.scrub.result.remaining }), metaColor: state.scrub.result.remaining === 0 ? palette.greenText : palette.redText, children: <ScrubBody state={state} lang={factory.lang} /> };
  if (state.evaluation.static && state.preview) slots.results.eval = { meta: state.evaluation.static.passed && state.evaluation.keyword?.passed ? dt.evalMetaDone : "—", children: <EvalBody state={state} lang={factory.lang} /> };

  const css = `.app-pick{margin:0;position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:0 14px;border:1.5px solid ${palette.navy};border-radius:999px;background:${palette.white};color:${palette.navy};font-size:12px;font-weight:700;cursor:pointer}.app-pick:hover:not([data-disabled]){border-color:${palette.blue}}.app-pick:focus-within{outline:2px solid ${palette.navy};outline-offset:2px}.app-pick[data-disabled]{opacity:.5;cursor:default}.app-solid{min-height:34px;padding:0 14px;border:0;border-radius:999px;background:${palette.navy};color:${palette.white};font:inherit;font-size:12px;font-weight:700;cursor:pointer}.app-solid:disabled{opacity:.5;cursor:default}.app-factory textarea:focus-visible{outline:2px solid ${palette.navy};outline-offset:1px}`
    // The chip list scrolls after about six rows, so the sample still fits; the padding keeps a focused chip's ring inside the clipped box.
    + `.app-chips{max-height:272px;overflow-y:auto;overscroll-behavior:contain;padding:4px;margin:-4px}.app-chips:focus-visible{outline:2px solid ${palette.navy};outline-offset:2px}`
    // A tall memory card would stretch the gates card and centre the gates below the fold; when the cards stack, the gates come first once a brain is loaded.
    // The pack card gets the same cap, or a tall memory card stretches it and pushes Confirm and publish below the fold.
    + `.app-center,.app-factory [data-pack=verified]{max-height:max(400px,calc(100vh - 140px))}@media(max-width:907px){.app-factory[data-phase] .app-center{order:-1}}`
    // The navy ring of /demo is invisible on the navy pack card.
    + `.app-factory [data-pack=verified] button:focus-visible{outline:2px solid ${palette.white};outline-offset:3px}`
    // Japanese notes break between phrases, not inside a word such as つながって.
    + `.app-phrase{word-break:auto-phrase}`;
  return <section className="app-factory" aria-labelledby="factory" data-testid={loaded ? "review-screen" : undefined} data-phase={loaded ? (finished ? "ready" : "running") : undefined}>
    <style>{css}</style>
    <h2 id="factory" className="app-vh">{t.factoryTitle}</h2>
    {loaded && <p role="status" className="app-vh" data-testid="factory-status">{finished ? (blocker ? fill(t.whyBlocked, { reason: blocker.text }) : t.doneLabel) : fill(t.factorySr, { n: gate, label: dt.gates[Math.max(gate - 1, 0)] })}</p>}
    <FactoryView view={view} data={data} slots={slots} />
  </section>;
}
