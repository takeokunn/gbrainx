import {
  buildForbiddenDictionary, checkDistillation, classify, classifyParagraphs, createPack, distill, distilledMarkdown, parse,
  evaluateKeywords, evaluateStatic, hasUnconfirmedParagraphs, passesPruning, previewPackRedactions, scrubDetailed,
  type CitedText, type DistilledField, type DistilledPack, type ForbiddenDictionary,
  type Pack, type PackInput, type Page, type Paragraph, type ScrubResult, type StaticEvaluation,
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
export type FactoryState = {
  pages: Page[];
  stage: 0 | 1 | 2 | 3 | 4;
  draft: Pack | null;
  title: string;
  signature: string;
  domain: string;
  paragraphs: Paragraph[];
  // Paragraphs as they were before the last bulk review; only the next action can use it.
  undoParagraphs: Paragraph[] | null;
  unconfirmed: boolean;
  removedIsolatedCount: number;
  pruningPassed: boolean;
  distilled: DistilledPack | null;
  distillationCheck: ReturnType<typeof checkDistillation> | null;
  scrub: FactoryScrub | null;
  evaluation: FactoryEvaluation;
};

const emptyEvaluation = (): FactoryEvaluation => ({ problem: "", testNames: [], testCode: [], keywords: [], static: null, keyword: null });
export const initialFactoryState: FactoryState = {
  pages: [], stage: 0, draft: null,
  title: "Stripe Double-Charge Prevention", signature: "duplicate charge", domain: "payments",
  paragraphs: [], undoParagraphs: null, unconfirmed: false, removedIsolatedCount: 0, pruningPassed: false,
  distilled: null, distillationCheck: null, scrub: null, evaluation: emptyEvaluation(),
};

export type ReviewScope = { by: "all" } | { by: "page"; pageId: string } | { by: "reason"; reason: string };

// Yellow paragraphs (confidence below 0.7) need a person; confident ones are decided by the classifier.
export const isPending = (paragraph: Paragraph) => paragraph.confidence < 0.7 && !paragraph.confirmed;

export type ReviewCounts = { pending: number; kept: number; dropped: number };
export function reviewCounts(paragraphs: readonly Paragraph[]): ReviewCounts {
  const counts = { pending: 0, kept: 0, dropped: 0 };
  for (const paragraph of paragraphs) {
    if (isPending(paragraph)) counts.pending++;
    else if (paragraph.keep) counts.kept++;
    else counts.dropped++;
  }
  return counts;
}

export function scopeMatches(scope: ReviewScope, paragraph: Paragraph): boolean {
  return scope.by === "all" || (scope.by === "page" ? paragraph.pageId === scope.pageId : paragraph.reason === scope.reason);
}

export type FactoryAction =
  | { type: "load"; pages: Page[] }
  | { type: "classify" }
  | { type: "review"; id: string; keep: boolean }
  | { type: "bulk-review"; scope: ReviewScope; keep: boolean }
  | { type: "undo-bulk" }
  | { type: "compile"; emptyFieldText?: string }
  | { type: "select-connected" }
  | { type: "distill-field"; field: DistilledField; entries: CitedText[] }
  | { type: "signatures"; values: string[] }
  | { type: "evaluation-input"; problem: string; testNames: string[]; testCode: string[]; keywords: string[] }
  | { type: "confirm-scrub" }
  | { type: "scrub" }
  | { type: "field"; field: "title" | "domain" | "signature"; value: string }
  | { type: "draft"; draft: Pack }
  | { type: "reset" };

function clearWork(state: FactoryState): FactoryState {
  return { ...state, draft: null, distilled: null, distillationCheck: null, scrub: null,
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
    title: state.title, domain: state.domain, version: "v1", errorSignatures: distilled.errorSignatures, existingIds,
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
  return { ...state, draft: null, distilled, distillationCheck: checkDistillation(distilled),
    scrub: { dictionary, result, before, confirmed: false, adversarialReview: "not-applicable" },
    evaluation: { ...state.evaluation,
      static: hasCopyTargets ? staticResult : { ...staticResult, copying: false, passed: false },
      keyword: evaluateKeywords(result.markdown, state.evaluation.keywords) } };
}

export function factoryReducer(state: FactoryState, action: FactoryAction): FactoryState {
  const next = reduce(state, action);
  return next.undoParagraphs && action.type !== "bulk-review" && action.type !== "undo-bulk" ? { ...next, undoParagraphs: null } : next;
}

function reduce(state: FactoryState, action: FactoryAction): FactoryState {
  switch (action.type) {
    case "load": return { ...clearWork(state), pages: action.pages, paragraphs: [], unconfirmed: false, removedIsolatedCount: 0, pruningPassed: false, evaluation: emptyEvaluation(), stage: 1 };
    case "classify": {
      const pages = state.pages.map((page) => { const category = classify(page); return { ...page, class: category, keep: category === "expertise" }; });
      const paragraphs = classifyParagraphs(pages);
      return { ...clearWork(state), pages, paragraphs, unconfirmed: hasUnconfirmedParagraphs(paragraphs), removedIsolatedCount: 0, pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "review": {
      if (!state.paragraphs.some((paragraph) => paragraph.id === action.id)) return state;
      const paragraphs = state.paragraphs.map((paragraph) => paragraph.id === action.id ? { ...paragraph, keep: action.keep, confirmed: true } : paragraph);
      return { ...clearWork(state), paragraphs, unconfirmed: hasUnconfirmedParagraphs(paragraphs), removedIsolatedCount: 0, pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "bulk-review": {
      if (!state.paragraphs.some((paragraph) => isPending(paragraph) && scopeMatches(action.scope, paragraph))) return state;
      // Keeping never overrides the classifier: only expertise paragraphs are kept, so the secret, customer and purchased rules still hold.
      const paragraphs = state.paragraphs.map((paragraph) => isPending(paragraph) && scopeMatches(action.scope, paragraph) ? { ...paragraph, keep: action.keep && paragraph.class === "expertise", confirmed: true } : paragraph);
      return { ...clearWork(state), paragraphs, undoParagraphs: state.paragraphs, unconfirmed: hasUnconfirmedParagraphs(paragraphs), removedIsolatedCount: 0, pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "undo-bulk": {
      if (!state.undoParagraphs) return state;
      const paragraphs = state.undoParagraphs;
      return { ...clearWork(state), paragraphs, undoParagraphs: null, unconfirmed: hasUnconfirmedParagraphs(paragraphs), removedIsolatedCount: 0, pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "compile": {
      if (!passesPruning(state.paragraphs) || !state.paragraphs.some((paragraph) => paragraph.keep)) return state;
      const retained = new Set(state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.pageId));
      const pages = state.pages.map((page) => {
        const markdown = state.paragraphs.filter((paragraph) => paragraph.pageId === page.id && paragraph.keep).map((paragraph) => paragraph.markdown).join("\n\n");
        return { ...page, keep: retained.has(page.id), links: parse([{ name: `${page.id}.md`, markdown }])[0].links };
      });
      const dictionary = buildForbiddenDictionary(state.pages.filter((page) => !retained.has(page.id)), state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.markdown));
      return recompute({ ...state, pages, stage: 3 }, { ...distill(pages, state.paragraphs, dictionary), emptyFieldText: action.emptyFieldText });
    }
    case "select-connected": {
      if (!state.distilled) return state;
      const isolated = new Set(state.distillationCheck?.isolatedPageIds ?? []);
      if (!isolated.size) return state;
      const paragraphs = state.paragraphs.map((paragraph) => isolated.has(paragraph.pageId) ? { ...paragraph, keep: false, confirmed: true } : paragraph);
      const next = { ...state, paragraphs, removedIsolatedCount: isolated.size, unconfirmed: hasUnconfirmedParagraphs(paragraphs), pruningPassed: passesPruning(paragraphs) };
      if (!paragraphs.some((paragraph) => paragraph.keep)) return { ...clearWork(next), pages: state.pages.map((page) => isolated.has(page.id) ? { ...page, keep: false } : page), stage: 2 };
      return factoryReducer(next, { type: "compile", emptyFieldText: state.distilled.emptyFieldText });
    }
    case "distill-field":
      return state.distilled ? recompute(state, { ...state.distilled, fields: { ...state.distilled.fields, [action.field]: action.entries } }) : state;
    case "signatures": return state.distilled ? recompute(state, { ...state.distilled, errorSignatures: action.values }) : state;
    case "evaluation-input": {
      const next = { ...state, evaluation: { ...state.evaluation, problem: action.problem, testNames: action.testNames, testCode: action.testCode, keywords: action.keywords } };
      return next.distilled ? recompute(next, next.distilled) : next;
    }
    case "confirm-scrub": {
      if (!state.scrub || state.scrub.result.remaining !== 0) return state;
      try {
        const { pages, input } = buildFactoryPackInput(state, new Date().toISOString());
        previewPackRedactions(pages, input);
        return { ...state, scrub: { ...state.scrub, confirmed: true } };
      } catch { return state; }
    }
    case "scrub": return { ...state, stage: 3 };
    case "field": return { ...state, [action.field]: action.value, draft: null, stage: 3, scrub: state.scrub && { ...state.scrub, confirmed: false } };
    case "draft": {
      if (!state.pruningPassed || !state.distillationCheck?.passed || !state.scrub?.confirmed || state.scrub.result.remaining !== 0 || !state.evaluation.problem.trim() || !state.evaluation.static?.passed || state.evaluation.keywords.length < 2 || state.evaluation.keywords.length > 3 || !state.evaluation.keyword?.passed) return state;
      return { ...state, draft: action.draft, stage: 4 };
    }
    case "reset": return { ...initialFactoryState, title: state.title, signature: state.signature, domain: state.domain };
  }
}
