import {
  scrubDetailed, StaticEvaluationError, previewPackRedactions,
  type DistilledField, type Page,
} from "../../packages/core/src/index";
import { resolveLink } from "../../packages/core/src/links";
import { buildFactoryPackInput, factoryReducer, type FactoryState, type PackPreview, type ScrubRow } from "./factory-state";

export const FIELDS: DistilledField[] = ["symptom", "cause", "fix", "avoid", "verify"];
const MAX_ROWS = 50;

const stopWords = new Set(["about", "after", "also", "because", "before", "being", "both", "could", "does", "each", "even", "every", "from", "have", "into", "must", "only", "other", "over", "same", "should", "some", "such", "than", "that", "their", "then", "there", "these", "they", "this", "those", "used", "using", "were", "when", "where", "which", "while", "will", "with", "would", "your", "symptom", "cause", "avoid", "verify", "redacted"]);

type Counted = Map<string, { count: number; first: number }>;
function countWords(text: string): Counted {
  const counted: Counted = new Map();
  const bump = (word: string, index: number) => { const entry = counted.get(word); if (entry) entry.count++; else counted.set(word, { count: 1, first: index }); };
  for (const match of text.matchAll(/[A-Za-z][A-Za-z'-]{4,}/g)) if (!stopWords.has(match[0].toLowerCase())) bump(match[0], match.index);
  if (!counted.size) for (const match of text.matchAll(/[\p{Script=Han}\p{Script=Katakana}ー]{2,}/gu)) bump(match[0], match.index);
  return counted;
}
const ranked = (text: string) => [...countWords(text)].sort((a, b) => b[1].count - a[1].count || a[1].first - b[1].first).map(([word]) => word);

// Prose of the distilled summary without the field headings and the [source] markers.
const proseOf = (markdown: string) => markdown.replace(/^## \w+$/gm, " ").replace(/\[[^\]]*\]/g, " ");

export function pickKeywords(markdown: string, sourceIds: string[]): string[] {
  const words = ranked(proseOf(markdown)).slice(0, 3);
  // A summary without a usable word still names its sources, which always appear in the text.
  const fallback = sourceIds.filter((id) => markdown.includes(id));
  return (words.length >= 2 ? words : [...words, ...fallback]).slice(0, 3);
}

export function deriveIdentity(state: FactoryState): { title: string; domain: string } {
  const kept = state.pages.filter((page) => page.keep);
  const ids = kept.map((page) => page.id);
  const incoming = new Map(ids.map((id) => [id, 0]));
  for (const page of kept) for (const link of new Set(page.links)) {
    const target = resolveLink(link, ids);
    if (target && target !== page.id) incoming.set(target, (incoming.get(target) ?? 0) + 1);
  }
  const top = [...kept].sort((a, b) => (incoming.get(b.id) ?? 0) - (incoming.get(a.id) ?? 0))[0];
  const raw = (top?.title ?? "").replace(/\s+/g, " ").trim();
  // A parsed title equal to the file name is not something the author wrote.
  const title = (raw === top?.id ? raw.replace(/[-_]+/g, " ") : raw).slice(0, 60).trim();
  const domain = ranked(title)[0]?.toLowerCase() ?? "general";
  return { title: title ? title[0].toUpperCase() + title.slice(1) : "Expert brain", domain };
}

function searchTermPadding(pages: Page[], have: string[]): string[] {
  const clean = (value: string) => value.replace(/[^\p{L}\s'-]/gu, " ").replace(/\s+/g, " ").trim();
  const terms = [...have];
  for (const page of pages.filter((item) => item.keep)) {
    const term = clean(page.title === page.id ? page.id.replace(/[-_]+/g, " ") : page.title);
    if (term && term.length <= 40 && !terms.some((existing) => existing.toLowerCase() === term.toLowerCase())) terms.push(term);
    if (terms.length >= 3) break;
  }
  return terms.slice(0, 5);
}

const splitTerms = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

// Gate 1: classify (once) and apply the recommendation, or the author's choice, to every paragraph.
export function stageDecide(state: FactoryState): FactoryState {
  const classified = state.paragraphs.length ? state : factoryReducer(state, { type: "classify" });
  return factoryReducer(classified, { type: "decide" });
}

// Gate 2: compile, leave out pages that link to no other kept page, and fill the five fields and the search terms.
export function stageDistill(state: FactoryState): FactoryState {
  let next = factoryReducer(state, { type: "compile" });
  for (let round = 0; next.distilled && next.distillationCheck?.isolatedPageIds.length && round <= next.pages.length; round++) {
    next = factoryReducer(next, { type: "select-connected" });
  }
  const distilled = next.distilled;
  if (!distilled) return next;
  const taken = new Set<string>();
  const fields = { ...distilled.fields };
  for (const field of FIELDS) {
    const edit = next.edits.fields[field];
    if (edit) {
      fields[field] = [{ text: edit.text, sourceId: distilled.sourceIds.includes(edit.sourceId) ? edit.sourceId : distilled.sourceIds[0] ?? "" }];
      continue;
    }
    if (fields[field].some((entry) => entry.text.trim())) continue;
    const own = (distilled.fallbackCandidates ?? []).filter((candidate) => (candidate.field ?? "symptom") === field);
    const pick = own.find((candidate) => !taken.has(candidate.text)) ?? own[0];
    if (pick) { fields[field] = [{ text: pick.text, sourceId: pick.sourceId }]; taken.add(pick.text); }
  }
  const signatures = next.edits.signatures !== null ? splitTerms(next.edits.signatures)
    : distilled.errorSignatures.length >= 3 ? distilled.errorSignatures : searchTermPadding(next.pages, distilled.errorSignatures);
  return factoryReducer(factoryReducer(next, { type: "distill-all", fields, signatures }), { type: "identity", ...deriveIdentity(next) });
}

// Gate 3: scrub the kept text and keep the before and after pairs for the Scrub card.
export function stageScrub(state: FactoryState): FactoryState {
  if (!state.scrub) return state;
  const rows: ScrubRow[] = [];
  let rowTotal = 0;
  const seen = new Set<string>();
  for (const page of state.pages.filter((item) => item.keep)) {
    const text = state.paragraphs.filter((paragraph) => paragraph.pageId === page.id && paragraph.keep).map((paragraph) => paragraph.markdown).join("\n\n");
    for (const change of scrubDetailed(text, state.scrub.dictionary).changes) {
      const key = `${change.after}\0${change.before}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rowTotal++;
      if (rows.length < MAX_ROWS) rows.push({ kind: change.kind, before: change.before, after: change.after });
    }
  }
  return factoryReducer(state, { type: "preview", preview: { rows, rowTotal, redactions: null, issues: [], error: null } });
}

// Gate 4: write the problem, test name and keywords, run both evaluations, and dry-run the pack.
export function stageEvaluate(state: FactoryState): FactoryState {
  if (!state.distilled || !state.scrub) return state;
  const sources = state.distilled.sourceIds;
  const keywords = pickKeywords(state.scrub.result.markdown, sources);
  // Neither text may appear in the summary, or the copying check fails.
  let next = factoryReducer(state, { type: "evaluation-input", problem: `An agent needs the fix described in "${state.title}"`, testNames: [`${state.title}: the fix is cited and not copied`], testCode: [], keywords });
  const base: PackPreview = state.preview ?? { rows: [], rowTotal: 0, redactions: null, issues: [], error: null };
  let preview: PackPreview;
  try {
    const { pages, input } = buildFactoryPackInput(next, new Date().toISOString());
    preview = { ...base, redactions: previewPackRedactions(pages, input), issues: [], error: null };
  } catch (error) {
    preview = { ...base, redactions: null, issues: error instanceof StaticEvaluationError ? error.issues : [], error: error instanceof Error ? error.message : String(error) };
  }
  return factoryReducer(next, { type: "preview", preview });
}

// Everything between the load and the review, without pacing; the hook runs the same stages one by one.
export function runPipeline(state: FactoryState): FactoryState {
  return refreshAfterEdit(stageDecide(state));
}

// After the author edits a field or the search terms: rebuild the summary from the edits and run gates 3 and 4 again.
export function refreshAfterEdit(state: FactoryState): FactoryState {
  return stageEvaluate(stageScrub(stageDistill(state)));
}
