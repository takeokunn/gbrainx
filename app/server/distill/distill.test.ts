import { describe, expect, it } from "vitest";
import { PACK } from "../../demo/model";
import { demoMemoryPages } from "../demo-data";
import type { LlmClient } from "../types";
import { distill, hasCitationsForEveryClaim } from "./distill";

const pages = demoMemoryPages.filter((page) => page.keep);
const valid = {
  markdown: [
    "## 症状\n[[stripe-idempotency]] is missing. [stripe-idempotency]",
    "## 原因\n[[webhook-dedupe]] was not found. [webhook-dedupe]",
    "## 修正\nUse [[payment-retries]]. [payment-retries]",
    "## アンチパターン\nDo not omit the tool. [stripe-idempotency]",
  ].join("\n\n"),
  nodes: pages.map((page) => page.id),
  citations: pages.map((page) => page.id).map((id) => ({ id, source: id })),
};
const fake = (text: string): LlmClient => ({ complete: async () => text });

describe("distill", () => {
  it("returns the validated claims, nodes, and page citations", async () => {
    const result = await distill(pages, "+ buildInputs = [ openssl ];", fake(JSON.stringify(valid)));
    expect(result).toEqual({ ...valid, source: "live" });
    expect(hasCitationsForEveryClaim(result.markdown, result.citations)).toBe(true);
  });

  it.each(["json", "", "JSON"])("accepts a fenced JSON response with tag %s", async (tag) => {
    const response = `  \n\`\`\`${tag}\n${JSON.stringify(valid)}\n\`\`\`\n `;
    expect(await distill(pages, "", fake(response))).toEqual({ ...valid, source: "live" });
  });

  it.each([
    ["invalid JSON", "{"],
    ["unclosed fence", `\`\`\`json\n${JSON.stringify(valid)}`],
    ["missing citation", JSON.stringify({ ...valid, markdown: valid.markdown.replace(" [stripe-idempotency]", "") })],
    ["unknown source", JSON.stringify({ ...valid, citations: valid.citations.map((citation, index) => index === 0 ? { ...citation, source: "unknown" } : citation) })],
    ["unknown reference", JSON.stringify({ ...valid, markdown: valid.markdown.replace("[stripe-idempotency]", "[unknown]") })],
    ["heading order", JSON.stringify({ ...valid, markdown: valid.markdown.replace("## 症状", "## 原因") })],
    ["empty section", JSON.stringify({ ...valid, markdown: valid.markdown.replace("[[stripe-idempotency]] is missing. [stripe-idempotency]", "") })],
    ["duplicate node", JSON.stringify({ ...valid, nodes: [valid.nodes[0], valid.nodes[0], valid.nodes[2]] })],
    ["too few nodes", JSON.stringify({ ...valid, nodes: valid.nodes.slice(0, 2) })],
    ["unknown node", JSON.stringify({ ...valid, nodes: ["unknown", ...valid.nodes.slice(1)], markdown: valid.markdown.replace("[[stripe-idempotency]]", "[[unknown]]") })],
  ])("uses the fixed mock for %s", async (_reason, response) => {
    const result = await distill(pages, "", fake(response));
    expect(result.source).toBe("mock");
    expect(result.nodes).toEqual(PACK.nodes);
    expect(hasCitationsForEveryClaim(result.markdown, result.citations)).toBe(true);
  });

  it("uses the fixed mock when the client rejects", async () => {
    const result = await distill(pages, "", { complete: async () => { throw new Error("unavailable"); } });
    expect(result.source).toBe("mock");
    expect(result.nodes).toEqual(PACK.nodes);
  });
});
