import { describe, expect, it } from "vitest";
import { PACK } from "../../demo/model";
import { demoMemoryPages } from "../demo-data";
import type { LlmClient } from "../types";
import { distill, hasCitationsForEveryClaim } from "./distill";

const pages = demoMemoryPages.filter((page) => page.keep);
const valid = {
  markdown: [
    "## 症状\n[[pkg-config]] is missing. [pkg-config]",
    "## 原因\n[[openssl-dev-output]] was not found. [openssl-dev-output]",
    "## 修正\nUse [[nixos-stdenv]]. [nixos-stdenv]",
    "## アンチパターン\nDo not omit the tool. [pkg-config]",
  ].join("\n\n"),
  nodes: PACK.nodes,
  citations: PACK.nodes.map((id) => ({ id, source: id })),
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
    ["missing citation", JSON.stringify({ ...valid, markdown: valid.markdown.replace(" [pkg-config]", "") })],
    ["unknown source", JSON.stringify({ ...valid, citations: valid.citations.map((citation, index) => index === 0 ? { ...citation, source: "unknown" } : citation) })],
    ["unknown reference", JSON.stringify({ ...valid, markdown: valid.markdown.replace("[pkg-config]", "[unknown]") })],
    ["heading order", JSON.stringify({ ...valid, markdown: valid.markdown.replace("## 症状", "## 原因") })],
    ["empty section", JSON.stringify({ ...valid, markdown: valid.markdown.replace("[[pkg-config]] is missing. [pkg-config]", "") })],
    ["duplicate node", JSON.stringify({ ...valid, nodes: [valid.nodes[0], valid.nodes[0], valid.nodes[2]] })],
    ["too few nodes", JSON.stringify({ ...valid, nodes: valid.nodes.slice(0, 2) })],
    ["unknown node", JSON.stringify({ ...valid, nodes: ["unknown", ...valid.nodes.slice(1)], markdown: valid.markdown.replace("[[pkg-config]]", "[[unknown]]") })],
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
