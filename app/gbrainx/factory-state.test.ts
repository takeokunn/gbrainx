import { describe, expect, it } from "vitest";
import { createPack, parse } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState, type FactoryState } from "./factory-state";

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
  it("blocks compilation until low-confidence paragraphs are decided and excluded classes cannot be retained", () => {
    let state = classified();
    expect(state.unconfirmed).toBe(true);
    expect(factoryReducer(state, { type: "compile" }).distilled).toBeNull();
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) {
      state = factoryReducer(state, { type: "review", id: paragraph.id, keep: false });
    }
    expect(state.unconfirmed).toBe(false);
    expect(state.pruningPassed).toBe(true);
    const customerPages = parse([{ name: "customer-case.md", markdown: "Customer note." }]);
    let unsafe = factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: customerPages }), { type: "classify" });
    unsafe = factoryReducer(unsafe, { type: "review", id: unsafe.paragraphs[0].id, keep: true });
    expect(unsafe.pruningPassed).toBe(false);
    expect(factoryReducer(unsafe, { type: "compile" }).distilled).toBeNull();
    state = factoryReducer(state, { type: "compile" });
    expect(state.distilled?.sourceIds.length).toBeGreaterThan(0);
    expect(state.scrub?.result.remaining).toBe(0);
  });

  it("exposes the redaction diff and clears confirmation when distilled text changes", () => {
    let state = classified();
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) state = factoryReducer(state, { type: "review", id: paragraph.id, keep: false });
    state = factoryReducer(state, { type: "compile" });
    const sourceId = state.distilled!.sourceIds[0];
    state = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: "Review the orderKey.", sourceId }] });
    expect(state.scrub!.dictionary.terms).toContain("Review");
    expect(state.scrub!.before).toContain("Review the orderKey");
    expect(state.scrub!.result.markdown).not.toContain("Review the orderKey");
    expect(state.scrub!.result.changes.some((change) => change.kind === "NAME")).toBe(true);
    state = factoryReducer(state, { type: "confirm-scrub" });
    expect(state.scrub!.confirmed).toBe(true);
    state = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: "Changed fix", sourceId }] });
    expect(state.scrub!.confirmed).toBe(false);
  });

  it("requires review and both evaluations before creating a scrubbed draft, and invalidates it on edits", () => {
    const input = pages.map((page) => page.id === "a" ? { ...page, markdown: `${page.markdown}\n\nReview retained context.\n\nOmitted unique detail.` } : page);
    let state = factoryReducer(factoryReducer(initialFactoryState, { type: "load", pages: input }), { type: "classify" });
    const omitted = state.paragraphs.find((paragraph) => paragraph.markdown === "Omitted unique detail.")!;
    state = factoryReducer(state, { type: "review", id: omitted.id, keep: false });
    for (const paragraph of state.paragraphs.filter((item) => item.confidence < 0.7)) state = factoryReducer(state, { type: "review", id: paragraph.id, keep: false });
    state = factoryReducer(state, { type: "compile" });
    const draft = createPack(state.pages, { title: state.title, domain: state.domain, version: "v1", errorSignatures: [state.signature], eval: { without: "before", with: "after", recorded: true }, createdAt: "2026-01-01" });
    expect(factoryReducer(state, { type: "draft", draft }).draft).toBeNull();
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: [], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.evaluation.static?.passed).toBe(false);
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: ["Retry charge"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.evaluation.static?.copying).toBe(false);
    state = factoryReducer(state, { type: "evaluation-input", problem: "A failing test output", testNames: ["unique failing test"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(state.distillationCheck?.passed).toBe(true);
    expect(state.evaluation.static?.passed).toBe(true);
    expect(state.evaluation.keyword?.passed).toBe(true);
    expect(factoryReducer(state, { type: "draft", draft }).draft).toBeNull();
    state = factoryReducer(state, { type: "confirm-scrub" });
    const unsafe = { ...draft, title: "Review payments" };
    expect(factoryReducer(state, { type: "draft", draft: unsafe }).draft).toBeNull();
    const copied = factoryReducer(state, { type: "evaluation-input", problem: "failure output:\nUse orderKey and event.id.", testNames: ["unique failing test"], testCode: [], keywords: ["orderKey", "event.id"] });
    expect(copied.evaluation.static?.copying).toBe(false);
    expect(factoryReducer(copied, { type: "draft", draft }).draft).toBeNull();
    let oversized = factoryReducer(state, { type: "distill-field", field: "fix", entries: [{ text: `Use orderKey and event.id. ${"x".repeat(2100)}`, sourceId: state.distilled!.sourceIds[0] }] });
    expect(oversized.evaluation.static?.passed).toBe(true);
    oversized = factoryReducer(oversized, { type: "confirm-scrub" });
    expect(factoryReducer(oversized, { type: "draft", draft }).draft).toBeNull();
    state = factoryReducer(state, { type: "draft", draft });
    expect(state.draft?.markdown).toBe(state.scrub?.result.markdown);
    expect(state.draft?.summary).toBe(state.scrub?.result.markdown);
    expect(draft.pages.find((page) => page.id === "a")?.markdown).toContain("Omitted unique detail.");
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
    expect(reset.stage).toBe(0);
  });
});
