import { describe, expect, it } from "vitest";
import { createPack, parse } from "../../packages/core/src/index";
import { factoryReducer, initialFactoryState } from "./factory-state";

describe("factory state", () => {
  it("classifies loaded pages and invalidates a draft when its inputs change", () => {
    const pages = parse([
      { name: "guide.md", markdown: "# Guide\nRepair the request." },
      { name: "standup-notes.md", markdown: "# Standup\nInternal notes." },
    ]);
    const loaded = factoryReducer(initialFactoryState, { type: "load", pages });
    const classified = factoryReducer(loaded, { type: "classify" });
    expect(classified.stage).toBe(2);
    expect(classified.pages.map(({ keep }) => keep)).toEqual([true, false]);
    const scrubbed = factoryReducer(classified, { type: "scrub" });
    const draft = createPack(scrubbed.pages, { title: scrubbed.title, domain: scrubbed.domain, version: "v1", errorSignatures: [scrubbed.signature], eval: { without: "before", with: "after", recorded: true }, createdAt: "2026-01-01" });
    const prepared = factoryReducer(scrubbed, { type: "draft", draft });
    expect(prepared.stage).toBe(4);
    expect(prepared.draft?.nodes).toEqual(["guide"]);
    const edited = factoryReducer(prepared, { type: "field", field: "title", value: "New title" });
    expect(edited.stage).toBe(3);
    expect(edited.draft).toBeNull();
    expect(edited.title).toBe("New title");
  });

  it("clears the previous draft on new input and preserves form fields on reset", () => {
    const pages = parse([{ name: "guide.md", markdown: "# Guide" }]);
    const edited = factoryReducer(initialFactoryState, { type: "field", field: "domain", value: "custom" });
    const draft = createPack(pages, { title: edited.title, domain: edited.domain, version: "v1", errorSignatures: [edited.signature], eval: { without: "before", with: "after", recorded: true }, createdAt: "2026-01-01" });
    const prepared = factoryReducer(edited, { type: "draft", draft });
    const reloaded = factoryReducer(prepared, { type: "load", pages });
    expect(reloaded.stage).toBe(1);
    expect(reloaded.draft).toBeNull();
    const reset = factoryReducer(reloaded, { type: "reset" });
    expect(reset.pages).toEqual([]);
    expect(reset.stage).toBe(0);
    expect(reset.domain).toBe("custom");
  });
});
