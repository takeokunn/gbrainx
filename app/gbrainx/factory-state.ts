import {
  buildForbiddenDictionary, checkDistillation, classify, classifyParagraphs, createPack, distill, distilledMarkdown, parse,
  evaluateKeywords, evaluateStatic, passesPruning, previewPackRedactions, scrubDetailed,
  type CitedText, type DistilledField, type DistilledPack, type ForbiddenDictionary,
  type Pack, type PackInput, type PackRedaction, type Page, type Paragraph, type ScrubResult, type StaticEvaluation, type StaticEvaluationIssue,
} from "../../packages/core/src/index";

export type FactoryEvaluation = {
  problem: string;
  testNames: string[];
  testCode: string[];
  keywords: string[];
  static: StaticEvaluation | null;
  keyword: ReturnType<typeof evaluateKeywords> | null;
};
export type FactoryScrub = { dictionary: ForbiddenDictionary; result: ScrubResult; before: string; confirmed: boolean; adversarialReview: "not-applicable" };
export type ScrubRow = { kind: string; before: string; after: string };
// What the pack would contain, worked out once per pipeline run so rendering never has to scrub.
export type PackPreview = {
  rows: ScrubRow[];
  rowTotal: number;
  redactions: PackRedaction[] | null;
  issues: StaticEvaluationIssue[];
  error: string | null;
};
// What the author typed; it survives a pipeline re-run.
export type FactoryEdits = { fields: Partial<Record<DistilledField, CitedText>>; signatures: string | null };
export type FactoryState = {
  pages: Page[];
  draft: Pack | null;
  title: string;
  domain: string;
  paragraphs: Paragraph[];
  // Paragraph id to the author's Keep (true) or Drop (false); anything absent follows the recommendation.
  choices: Record<string, boolean>;
  edits: FactoryEdits;
  removedIsolatedCount: number;
  pruningPassed: boolean;
  distilled: DistilledPack | null;
  distillationCheck: ReturnType<typeof checkDistillation> | null;
  scrub: FactoryScrub | null;
  preview: PackPreview | null;
  evaluation: FactoryEvaluation;
};

const emptyEvaluation = (): FactoryEvaluation => ({ problem: "", testNames: [], testCode: [], keywords: [], static: null, keyword: null });
const emptyEdits = (): FactoryEdits => ({ fields: {}, signatures: null });
export const initialFactoryState: FactoryState = {
  pages: [], draft: null, title: "", domain: "",
  paragraphs: [], choices: {}, edits: emptyEdits(), removedIsolatedCount: 0, pruningPassed: false,
  distilled: null, distillationCheck: null, scrub: null, preview: null, evaluation: emptyEvaluation(),
};

// The classifier recommends keeping expertise only. The author may also keep a personal paragraph, but
// secret, customer and purchased paragraphs stay out whatever was chosen.
export const recommendedKeep = (paragraph: Paragraph) => paragraph.class === "expertise";
export const isKept = (paragraph: Paragraph, choices: Record<string, boolean>) =>
  (paragraph.class === "expertise" || paragraph.class === "personal") && (choices[paragraph.id] ?? recommendedKeep(paragraph));

export type ReviewTag = "recKeep" | "recDrop" | "keepOk" | "dropOk" | "keptIsolated";

// The tag on a flagged paragraph's card. `settled` is true once the last run finished; then a Keep the run dropped
// for having no links says so, in step with the pack line that counts it.
export function reviewTag(paragraph: Paragraph, choices: Record<string, boolean>, settled: boolean): ReviewTag {
  const wanted = isKept(paragraph, choices);
  if (choices[paragraph.id] === undefined) return wanted ? "recKeep" : "recDrop";
  if (!wanted) return "dropOk";
  return settled && !paragraph.keep ? "keptIsolated" : "keepOk";
}

// The listed price of every pack made here, in USD.
export const LIST_PRICE_USD = 0.5;

export type FactoryAction =
  | { type: "load"; pages: Page[] }
  | { type: "classify" }
  | { type: "decide" }
  | { type: "choose"; ids: string[]; keep: boolean }
  | { type: "compile"; emptyFieldText?: string }
  | { type: "select-connected" }
  | { type: "distill-field"; field: DistilledField; entries: CitedText[] }
  | { type: "distill-all"; fields: DistilledPack["fields"]; signatures: string[] }
  | { type: "edit-field"; field: DistilledField; text: string; sourceId: string }
  | { type: "edit-signatures"; text: string }
  | { type: "signatures"; values: string[] }
  | { type: "evaluation-input"; problem: string; testNames: string[]; testCode: string[]; keywords: string[] }
  | { type: "preview"; preview: PackPreview }
  | { type: "identity"; title: string; domain: string }
  | { type: "confirm-scrub" }
  | { type: "draft"; draft: Pack }
  | { type: "reset" };

function clearWork(state: FactoryState): FactoryState {
  return { ...state, draft: null, distilled: null, distillationCheck: null, scrub: null, preview: null,
    evaluation: { ...state.evaluation, static: null, keyword: null } };
}

export function buildFactoryPackInput(state: FactoryState, createdAt: string, existingIds?: string[]): { pages: Page[]; input: PackInput } {
  if (!state.distilled || !state.scrub) throw new Error("Compilation is required");
  const sourceIds = new Map<string, string>();
  const pages = state.pages.flatMap((page) => {
    const retained = state.paragraphs.filter((paragraph) => paragraph.pageId === page.id && paragraph.keep);
    if (!retained.length) return [];
    retained.forEach((paragraph, index) => sourceIds.set(paragraph.id, `${page.id}#${index + 1}`));
    const markdown = retained.map((paragraph) => paragraph.markdown).join("\n\n");
    return [{ ...page, markdown, links: parse([{ name: `${page.id}.md`, markdown }])[0].links, keep: true }];
  });
  const fields = Object.fromEntries(Object.entries(state.distilled.fields).map(([field, entries]) => [field,
    entries.map((entry) => ({ ...entry, sourceId: sourceIds.get(entry.sourceId) ?? "" }))])) as DistilledPack["fields"];
  const distilled = { ...state.distilled, fields };
  const input: PackInput = {
    title: state.title, domain: state.domain, version: "v1", priceUsd: LIST_PRICE_USD, errorSignatures: distilled.errorSignatures, existingIds,
    eval: { without: "Previously recorded result", with: "Previously recorded result", recorded: true }, createdAt,
    forbiddenDictionary: state.scrub.dictionary,
    staticEvaluation: { distilled, testNames: state.evaluation.testNames, testCode: [...state.evaluation.testCode, ...state.evaluation.problem.split(/\r?\n/)], keywords: state.evaluation.keywords },
  };
  return { pages, input };
}

export function createFactoryPack(state: FactoryState, createdAt: string, existingIds?: string[]): Pack {
  const { pages, input } = buildFactoryPackInput(state, createdAt, existingIds);
  return createPack(pages, input);
}

function recompute(state: FactoryState, distilled: DistilledPack): FactoryState {
  const retained = state.paragraphs.filter((paragraph) => paragraph.keep);
  const retainedIds = new Set(retained.map((paragraph) => paragraph.pageId));
  const dictionary = buildForbiddenDictionary(state.pages.filter((page) => !retainedIds.has(page.id)), retained.map((paragraph) => paragraph.markdown));
  const before = distilledMarkdown(distilled);
  const result = scrubDetailed(before, dictionary);
  const fields = Object.fromEntries(Object.entries(distilled.fields).map(([field, entries]) => [field,
    entries.map((entry) => ({ ...entry, text: scrubDetailed(entry.text, dictionary).markdown }))])) as DistilledPack["fields"];
  const sanitized = { ...distilled, fields, errorSignatures: distilled.errorSignatures.map((signature) => scrubDetailed(signature, dictionary).markdown) };
  const staticResult = evaluateStatic({ pack: sanitized, testNames: state.evaluation.testNames, testCode: [...state.evaluation.testCode, ...state.evaluation.problem.split(/\r?\n/)], dictionary });
  const hasCopyTargets = [...state.evaluation.testNames, ...state.evaluation.testCode].some((value) => value.trim());
  return { ...state, draft: null, preview: null, distilled, distillationCheck: checkDistillation(distilled),
    scrub: { dictionary, result, before, confirmed: false, adversarialReview: "not-applicable" },
    evaluation: { ...state.evaluation,
      static: hasCopyTargets ? staticResult : { ...staticResult, copying: false, passed: false },
      keyword: evaluateKeywords(result.markdown, state.evaluation.keywords) } };
}

export function factoryReducer(state: FactoryState, action: FactoryAction): FactoryState {
  switch (action.type) {
    case "load": return { ...initialFactoryState, pages: action.pages };
    case "classify": {
      const pages = state.pages.map((page) => { const category = classify(page); return { ...page, class: category, keep: category === "expertise" }; });
      return { ...clearWork(state), pages, paragraphs: classifyParagraphs(pages), removedIsolatedCount: 0, pruningPassed: false };
    }
    case "decide": {
      // The recommendation counts as the decision; the final human check is the publish confirmation.
      const paragraphs = state.paragraphs.map((paragraph) => ({ ...paragraph, keep: isKept(paragraph, state.choices), confirmed: true }));
      return { ...clearWork(state), paragraphs, removedIsolatedCount: 0, pruningPassed: passesPruning(paragraphs) };
    }
    case "choose": {
      const choices = { ...state.choices };
      for (const id of action.ids) choices[id] = action.keep;
      return factoryReducer({ ...state, choices }, { type: "decide" });
    }
    case "compile": {
      if (!passesPruning(state.paragraphs) || !state.paragraphs.some((paragraph) => paragraph.keep)) return state;
      const retained = new Set(state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.pageId));
      const pages = state.pages.map((page) => {
        const markdown = state.paragraphs.filter((paragraph) => paragraph.pageId === page.id && paragraph.keep).map((paragraph) => paragraph.markdown).join("\n\n");
        return { ...page, keep: retained.has(page.id), links: parse([{ name: `${page.id}.md`, markdown }])[0].links };
      });
      const dictionary = buildForbiddenDictionary(state.pages.filter((page) => !retained.has(page.id)), state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.markdown));
      return recompute({ ...state, pages }, { ...distill(pages, state.paragraphs, dictionary), emptyFieldText: action.emptyFieldText });
    }
    case "select-connected": {
      if (!state.distilled) return state;
      const isolated = new Set(state.distillationCheck?.isolatedPageIds ?? []);
      if (!isolated.size) return state;
      const paragraphs = state.paragraphs.map((paragraph) => isolated.has(paragraph.pageId) ? { ...paragraph, keep: false, confirmed: true } : paragraph);
      const next = { ...state, paragraphs, removedIsolatedCount: state.removedIsolatedCount + isolated.size, pruningPassed: passesPruning(paragraphs) };
      if (!paragraphs.some((paragraph) => paragraph.keep)) return { ...clearWork(next), pages: state.pages.map((page) => isolated.has(page.id) ? { ...page, keep: false } : page) };
      return factoryReducer(next, { type: "compile", emptyFieldText: state.distilled.emptyFieldText });
    }
    case "distill-field":
      return state.distilled ? recompute(state, { ...state.distilled, fields: { ...state.distilled.fields, [action.field]: action.entries } }) : state;
    case "distill-all":
      return state.distilled ? recompute(state, { ...state.distilled, fields: action.fields, errorSignatures: action.signatures }) : state;
    case "edit-field": return { ...state, edits: { ...state.edits, fields: { ...state.edits.fields, [action.field]: { text: action.text, sourceId: action.sourceId } } } };
    case "edit-signatures": return { ...state, edits: { ...state.edits, signatures: action.text } };
    case "signatures": return state.distilled ? recompute(state, { ...state.distilled, errorSignatures: action.values }) : state;
    case "evaluation-input": {
      const next = { ...state, evaluation: { ...state.evaluation, problem: action.problem, testNames: action.testNames, testCode: action.testCode, keywords: action.keywords } };
      return next.distilled ? recompute(next, next.distilled) : next;
    }
    case "preview": return { ...state, preview: action.preview };
    case "identity": return { ...state, title: action.title, domain: action.domain };
    case "confirm-scrub": {
      if (!state.scrub || state.scrub.result.remaining !== 0) return state;
      try {
        const { pages, input } = buildFactoryPackInput(state, new Date().toISOString());
        previewPackRedactions(pages, input);
        return { ...state, scrub: { ...state.scrub, confirmed: true } };
      } catch { return state; }
    }
    case "draft": {
      if (!state.pruningPassed || !state.distillationCheck?.passed || !state.scrub?.confirmed || state.scrub.result.remaining !== 0 || !state.evaluation.problem.trim() || !state.evaluation.static?.passed || state.evaluation.keywords.length < 2 || state.evaluation.keywords.length > 3 || !state.evaluation.keyword?.passed) return state;
      return { ...state, draft: action.draft };
    }
    case "reset": return initialFactoryState;
  }
}
