import { describe, expect, it } from "vitest";
import { createInitialStore, parse, previewPackRedactions } from "../../packages/core/src/index";
import { buildFactoryPackInput, createFactoryPack, factoryReducer, initialFactoryState, reviewTag, type FactoryState } from "./factory-state";

const pages = parse([
  { name: "a.md", markdown: "# Guide\n\n## symptom\nDuplicate charge. Retry charge. Charge repeated.\n\n## cause\nRetry lacks a key.\n\n## fix\nUse orderKey and event.id.\n\nSee [[b]]" },
  { name: "b.md", markdown: "# Guide B\n\n## avoid\nAvoid a retry without a key.\n\n## verify\nVerify the event id.\n\nSee [[a]]" },
  { name: "standup.md", markdown: "# Standup\n\nSee [[review]]." },
  { name: "review.md", markdown: "# Review\n\nReview this context." },
]);

function classified(): FactoryState {
  return factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages }), { type: "classify" });
}

describe("factory state", () => {
  it("removes isolated pages while retaining all connected components", () => {
    const inputs = parse([
      { name: "a.md", markdown: "# A\n\n## symptom\nA failure. See [[b]]." },
      { name: "b.md", markdown: "# B\n\n## fix\nFix the failure. See [[a]]." },
      { name: "c.md", markdown: "# C\n\n## cause\nOther issue. See [[d]]." },
      { name: "d.md", markdown: "# D\n\n## verify\nVerify. See [[c]]." },
      { name: "orphan.md", markdown: "# Orphan\n\nUnconnected note." },
    ]);
    let state = factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: inputs }), { type: "classify" });
    state = { ...state, paragraphs: state.paragraphs.map((p) => ({ ...p, class: "expertise", keep: true, confirmed: true })), pruningPassed: true };
    state = factoryReducer(state, { type: "compile" });
    expect(state.distillationCheck?.isolatedPageIds).toEqual(["orphan"]);
    state = factoryReducer(state, { type: "select-connected" });
    expect(state.pages.filter((page) => page.keep).map((page) => page.id)).toEqual(["a", "b", "c", "d"]);
    expect(state.paragraphs.filter((p) => p.pageId === "orphan").every((p) => !p.keep)).toBe(true);
    expect(state.distilled?.nodes.map((node) => node.id)).toEqual(["a", "b", "c", "d"]);
    expect(state.removedIsolatedCount).toBe(1);
    expect(state.distillationCheck?.isolatedPageIds).toEqual([]);
  });

  it("blocks compilation until low-confidence paragraphs are decided and excluded classes cannot be retained", () => {
    let state = classified();
    expect(state.pruningPassed).toBe(false);
    expect(factoryReducer(state, { type: "compile" }).distilled).toBeNull();
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) {
      state = factoryReducer(state, { type: "choose", ids: [paragraph.id], keep: false });
    }
    expect(state.pruningPassed).toBe(true);
    const customerPages = parse([{ name: "customer-case.md", markdown: "Customer note." }]);
    let unsafe = factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: customerPages }), { type: "classify" });
    // A customer paragraph stays out even when the author chooses to keep it.
    unsafe = factoryReducer(unsafe, { type: "choose", ids: [unsafe.paragraphs[0].id], keep: true });
    expect(unsafe.paragraphs[0].keep).toBe(false);
    expect(factoryReducer(unsafe, { type: "compile" }).distilled).toBeNull();
    state = factoryReducer(state, { type: "compile" });
    expect(state.distilled?.sourceIds.length).toBeGreaterThan(0);
    expect(state.scrub?.result.remaining).toBe(0);
  });

  it("does not confirm redactions before the pack can be previewed", () => {
    let state = classified();
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) state = factoryReducer(state, { type: "choose", ids: [paragraph.id], keep: false });
    state = factoryReducer(state, { type: "compile" });
    const sourceId = state.distilled!.sourceIds[0];
    state = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: "Review the orderKey.", sourceId }] });
    expect(state.scrub!.dictionary.terms).toContain("Review");
    expect(state.scrub!.before).toContain("Review the orderKey");
    expect(state.scrub!.result.markdown).not.toContain("Review the orderKey");
    expect(state.scrub!.result.changes.some((change) => change.kind === "NAME")).toBe(true);
    state = factoryReducer(state, { type: "confirm-scrub" });
    expect(state.scrub!.confirmed).toBe(false);
    state = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: "Changed fix", sourceId }] });
    expect(state.scrub!.confirmed).toBe(false);
  });

  it("requires review and both evaluations before creating a scrubbed draft, and invalidates it on edits", () => {
    const input = pages.map((page) => page.id === "a" ? { ...page, markdown: `${page.markdown}\n\nReview retained context.\n\nOmitted unique detail.` } : page);
    let state = factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: input }), { type: "classify" });
    const omitted = state.paragraphs.find((paragraph) => paragraph.markdown === "Omitted unique detail.")!;
    state = factoryReducer(state, { type: "choose", ids: [omitted.id], keep: false });
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) state = factoryReducer(state, { type: "choose", ids: [paragraph.id], keep: false });
    state = factoryReducer(factoryReducer(state, { type: "compile" }), { type: "identity", title: "Stripe Double-Charge Prevention", domain: "payments" });
    const placeholder = createInitialStore().packs[0];
    expect(factoryReducer(state, { type: "draft", draft: placeholder }).draft).toBeNull();
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: [], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.evaluation.static?.passed).toBe(false);
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: ["Retry charge"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.evaluation.static?.copying).toBe(false);
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: ["unique failing test"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.distillationCheck?.passed).toBe(true);
    expect(state.evaluation.static?.passed).toBe(true);
    expect(state.evaluation.keyword?.passed).toBe(true);
    const invalidSource = { ...state, distilled: { ...state.distilled!, fields: { ...state.distilled!.fields, fix: [{ text: "Use orderKey", sourceId: omitted.id }] } } };
    expect(() => createFactoryPack(invalidSource, "2026-01-01")).toThrow();
    const missingKeyword = { ...state, evaluation: { ...state.evaluation, keywords: ["orderKey", "absent-keyword"] } };
    expect(() => createFactoryPack(missingKeyword, "2026-01-01")).toThrow();
    expect(factoryReducer(state, { type: "draft", draft: placeholder }).draft).toBeNull();
    state = factoryReducer(state, { type: "confirm-scrub" });
    const copied = factoryReducer(state, { type: "evaluation-input", problem: "failure output:\nUse orderKey and event.id.", testNames: ["unique failing test"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(copied.evaluation.static?.copying).toBe(false);
    expect(factoryReducer(copied, { type: "draft", draft: placeholder }).draft).toBeNull();
    const draft = createFactoryPack(state, "2026-01-01");
    const packInput = buildFactoryPackInput(state, "2026-01-01");
    const seedIds = createInitialStore().packs.map((pack) => pack.id);
    expect(seedIds).toContain(draft.id);
    expect(createFactoryPack(state, "2026-01-01", seedIds).id).toBe(`${draft.id}-2`);
    const existingIds = [draft.id, `${draft.id}-2`];
    expect(buildFactoryPackInput(state, "2026-01-01", existingIds).input.existingIds).toEqual(existingIds);
    expect(createFactoryPack(state, "2026-01-01", existingIds).id).toBe(`${draft.id}-3`);
    expect(createFactoryPack(state, "2026-01-01").id).toBe(draft.id);
    const redactions = previewPackRedactions(packInput.pages, packInput.input);
    expect(redactions.some((item) => typeof item.location === "object" && item.location.pageId === "a" && item.kind === "NAME" && draft.pages.find((page) => page.id === "a")!.markdown.includes(item.symbol))).toBe(true);
    for (const item of redactions) {
      const location = item.location;
      const text = location === "summary" ? draft.summary : draft.pages.find((page) => page.id === location.pageId)?.markdown;
      expect(text).toContain(item.symbol);
    }
    state = factoryReducer(state, { type: "draft", draft });
    expect(state.draft).toEqual(draft);
    const output = state.draft!.pages.find((page) => page.id === "a")!.markdown;
    expect(output).not.toContain("Omitted unique detail.");
    expect(output).not.toContain("Review retained context.");
    expect(output).toContain("[REDACTED_NAME_");
    expect(state.draft!.pages.map((page) => page.id)).not.toContain("review");
    const edited = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: "Other fix", sourceId: state.distilled!.sourceIds[0] }] });
    expect(edited.draft).toBeNull();
    expect(edited.scrub?.confirmed).toBe(false);
    expect(edited.evaluation.keyword?.passed).toBe(false);
    const reset = factoryReducer(edited, { type: "reset" });
    expect(reset.pages).toEqual([]);
    expect(reset).toEqual(initialFactoryState);
  });

  it("tags a Keep that the finished run dropped for having no links", () => {
    const paragraph = { id: "orphan#1", pageId: "orphan", markdown: "Note.", class: "personal" as const, confidence: 0.5, reason: "", keep: false, confirmed: true };
    expect(reviewTag(paragraph, {}, true)).toBe("recDrop");
    expect(reviewTag(paragraph, { "orphan#1": false }, true)).toBe("dropOk");
    expect(reviewTag(paragraph, { "orphan#1": true }, false)).toBe("keepOk");
    expect(reviewTag(paragraph, { "orphan#1": true }, true)).toBe("keptIsolated");
    expect(reviewTag({ ...paragraph, keep: true }, { "orphan#1": true }, true)).toBe("keepOk");
    expect(reviewTag({ ...paragraph, class: "expertise", keep: true }, {}, true)).toBe("recKeep");
  });
});
