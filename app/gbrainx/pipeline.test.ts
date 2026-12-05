import { describe, expect, it } from "vitest";
import { parse } from "../../packages/core/src/index";
import { firstBlocker } from "./blockers";
import { createFactoryPack, factoryReducer, initialFactoryState, type FactoryState } from "./factory-state";
import { getT } from "./i18n";
import { FIELDS, pickKeywords, refreshAfterEdit, runPipeline } from "./pipeline";

const sample = parse(Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" })).map(([path, markdown]) => ({ name: path.replace("../../samples/brain/", ""), markdown })));
const load = (pages = sample): FactoryState => factoryReducer(initialFactoryState, { type: "load", pages });
const t = getT("en");

describe("automatic pipeline on the sample brain", () => {
  const state = runPipeline(load());

  it("passes every gate without any author action", () => {
    expect(firstBlocker(state, t, "en")).toBeNull();
    expect(state.pruningPassed).toBe(true);
    expect(state.distillationCheck?.passed).toBe(true);
    expect(state.scrub?.result.remaining).toBe(0);
    expect(state.evaluation.static?.passed).toBe(true);
    expect(state.evaluation.keyword?.passed).toBe(true);
    expect(state.preview?.redactions).not.toBeNull();
  });

  it("drops secret, customer and personal pages and the pages that link to no kept page", () => {
    const kept = state.pages.filter((page) => page.keep).map((page) => page.id).sort();
    expect(kept).toEqual(["payment-retries", "stripe-idempotency", "webhook-dedupe"]);
    expect(state.removedIsolatedCount).toBeGreaterThan(0);
  });

  it("fills the five fields with cited text and 3 to 5 search terms", () => {
    for (const field of FIELDS) {
      const [entry] = state.distilled!.fields[field];
      expect(entry.text.trim()).not.toBe("");
      expect(state.distilled!.sourceIds).toContain(entry.sourceId);
    }
    expect(state.distilled!.errorSignatures.length).toBeGreaterThanOrEqual(3);
    expect(state.distilled!.errorSignatures.length).toBeLessThanOrEqual(5);
    expect(state.evaluation.keywords.length).toBeGreaterThanOrEqual(2);
    expect(state.evaluation.keywords.length).toBeLessThanOrEqual(3);
  });

  it("derives the title from the kept content, not from a fixed default", () => {
    expect(state.title).toBe("Payment retries");
    expect(state.domain).toBe("payment");
  });

  it("makes a pack that holds none of the secrets in the sample", () => {
    const pack = createFactoryPack(state, "2026-01-01T00:00:00.000Z");
    const text = JSON.stringify(pack);
    for (const secret of ["sk_live_EXAMPLE0", "internal.corp.local", "reader@example.test", "acme-checkout", "aws-prod-account", "customer-8812"]) {
      expect(text).not.toContain(secret);
    }
    expect(pack.pages.map((page) => page.id).sort()).toEqual(["payment-retries", "stripe-idempotency", "webhook-dedupe"]);
  });
});

describe("author choices and edits", () => {
  const base = runPipeline(load());
  const yellow = base.paragraphs.find((paragraph) => paragraph.confidence < 0.7)!;

  it("keeps a recommended-drop paragraph the author turns on, then removes it again if it stands alone", () => {
    const kept = runPipeline(factoryReducer(base, { type: "choose", ids: [yellow.id], keep: true }));
    expect(kept.choices[yellow.id]).toBe(true);
    expect(kept.paragraphs.find((paragraph) => paragraph.id === yellow.id)!.keep).toBe(false);
    expect(firstBlocker(kept, t, "en")).toBeNull();
  });

  it("never keeps a secret paragraph, whatever is chosen", () => {
    const secret = base.paragraphs.find((paragraph) => paragraph.class === "secret")!;
    const next = runPipeline(factoryReducer(base, { type: "choose", ids: base.paragraphs.map((paragraph) => paragraph.id), keep: true }));
    expect(next.paragraphs.find((paragraph) => paragraph.id === secret.id)!.keep).toBe(false);
    expect(JSON.stringify(createFactoryPack(next, "2026-01-01T00:00:00.000Z"))).not.toContain("sk_live_EXAMPLE0");
  });

  it("keeps text the author edited when the gates run again", () => {
    let edited = factoryReducer(base, { type: "edit-field", field: "fix", text: "Pass orderKey(order) on every retry.", sourceId: base.distilled!.fields.fix[0].sourceId });
    edited = factoryReducer(edited, { type: "edit-signatures", text: "double charge\nretry key\nduplicate order" });
    const again = runPipeline(factoryReducer(edited, { type: "choose", ids: [yellow.id], keep: false }));
    expect(again.distilled!.fields.fix[0].text).toBe("Pass orderKey(order) on every retry.");
    expect(again.distilled!.errorSignatures).toEqual(["double charge", "retry key", "duplicate order"]);
    expect(refreshAfterEdit(edited).distilled!.fields.fix[0].text).toBe("Pass orderKey(order) on every retry.");
  });

  it("explains a blocked gate in plain words", () => {
    const emptied = refreshAfterEdit(factoryReducer(base, { type: "edit-field", field: "cause", text: "", sourceId: base.distilled!.fields.cause[0].sourceId }));
    expect(firstBlocker(emptied, t, "en")).toEqual({ gate: 2, text: "Fill the empty fields in the Distill card: Cause." });
    expect(firstBlocker(emptied, getT("ja"), "ja")?.text).toContain("原因");
    const single = runPipeline(load(parse([{ name: "only.md", markdown: "# Only\n\nA retry may charge twice." }])));
    expect(firstBlocker(single, t, "en")).toEqual({ gate: 2, text: t.blockedConnected });
    const none = runPipeline(load(parse([{ name: "customer-case.md", markdown: "Customer note." }])));
    expect(firstBlocker(none, t, "en")).toEqual({ gate: 1, text: t.blockedNoKept });
  });
});

describe("keywords", () => {
  it("come from the text and fall back to source ids when it has no usable word", () => {
    expect(pickKeywords("## fix\n\nUse orderKey for every retried charge. [a#1]", ["a#1"])).toEqual(["orderKey", "retried", "charge"]);
    expect(pickKeywords("## fix\n\n… [a#1]\n\n## cause\n\n… [b#1]", ["a#1", "b#1"])).toEqual(["a#1", "b#1"]);
  });
});
