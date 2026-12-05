import {
  buildForbiddenDictionary, checkDistillation, classify, classifyParagraphs, createPack, distill, distilledMarkdown, parse,
  evaluateKeywords, evaluateStatic, hasUnconfirmedParagraphs, passesPruning, scrubDetailed,
  type CitedText, type DistilledField, type DistilledPack, type ForbiddenDictionary,
  type Pack, type Page, type Paragraph, type ScrubResult, type StaticEvaluation,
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
  unconfirmed: boolean;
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
  paragraphs: [], unconfirmed: false, pruningPassed: false,
  distilled: null, distillationCheck: null, scrub: null, evaluation: emptyEvaluation(),
};

export type FactoryAction =
  | { type: "load"; pages: Page[] }
  | { type: "classify" }
  | { type: "review"; id: string; keep: boolean }
  | { type: "compile" }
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

export function createFactoryPack(state: FactoryState, createdAt: string): Pack {
  if (!state.distilled || !state.scrub) throw new Error("コンパイルが必要です。");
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
  return createPack(pages, {
    title: state.title, domain: state.domain, version: "v1", errorSignatures: distilled.errorSignatures,
    eval: { without: "事前に記録した結果", with: "事前に記録した結果", recorded: true }, createdAt,
    forbiddenDictionary: state.scrub.dictionary,
    staticEvaluation: { distilled, testNames: state.evaluation.testNames, testCode: [...state.evaluation.testCode, ...state.evaluation.problem.split(/\r?\n/)], keywords: state.evaluation.keywords },
  });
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
  switch (action.type) {
    case "load": return { ...clearWork(state), pages: action.pages, paragraphs: [], unconfirmed: false, pruningPassed: false, evaluation: emptyEvaluation(), stage: 1 };
    case "classify": {
      const pages = state.pages.map((page) => { const category = classify(page); return { ...page, class: category, keep: category === "expertise" }; });
      const paragraphs = classifyParagraphs(pages);
      return { ...clearWork(state), pages, paragraphs, unconfirmed: hasUnconfirmedParagraphs(paragraphs), pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "review": {
      if (!state.paragraphs.some((paragraph) => paragraph.id === action.id)) return state;
      const paragraphs = state.paragraphs.map((paragraph) => paragraph.id === action.id ? { ...paragraph, keep: action.keep, confirmed: true } : paragraph);
      return { ...clearWork(state), paragraphs, unconfirmed: hasUnconfirmedParagraphs(paragraphs), pruningPassed: passesPruning(paragraphs), stage: 2 };
    }
    case "compile": {
      if (!passesPruning(state.paragraphs) || !state.paragraphs.some((paragraph) => paragraph.keep)) return state;
      const retained = new Set(state.paragraphs.filter((paragraph) => paragraph.keep).map((paragraph) => paragraph.pageId));
      const pages = state.pages.map((page) => ({ ...page, keep: retained.has(page.id) }));
      return recompute({ ...state, stage: 3 }, distill(pages, state.paragraphs));
    }
    case "distill-field":
      return state.distilled ? recompute(state, { ...state.distilled, fields: { ...state.distilled.fields, [action.field]: action.entries } }) : state;
    case "signatures": return state.distilled ? recompute(state, { ...state.distilled, errorSignatures: action.values }) : state;
    case "evaluation-input": {
      const next = { ...state, evaluation: { ...state.evaluation, problem: action.problem, testNames: action.testNames, testCode: action.testCode, keywords: action.keywords } };
      return next.distilled ? recompute(next, next.distilled) : next;
    }
    case "confirm-scrub": return state.scrub && state.scrub.result.remaining === 0 ? { ...state, scrub: { ...state.scrub, confirmed: true } } : state;
    case "scrub": return { ...state, stage: 3 };
    case "field": return { ...state, [action.field]: action.value, draft: null, stage: 3 };
    case "draft": {
      if (!state.pruningPassed || !state.distillationCheck?.passed || !state.scrub?.confirmed || state.scrub.result.remaining !== 0 || !state.evaluation.problem.trim() || !state.evaluation.static?.passed || state.evaluation.keywords.length < 2 || state.evaluation.keywords.length > 3 || !state.evaluation.keyword?.passed) return state;
      return { ...state, draft: action.draft, stage: 4 };
    }
    case "reset": return { ...initialFactoryState, title: state.title, signature: state.signature, domain: state.domain };
  }
}
