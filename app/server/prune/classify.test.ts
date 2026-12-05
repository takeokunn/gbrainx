import { describe, expect, it } from "vitest";
import fixtures from "../../demo/data/fixtures.json";
import { demoMemoryPages } from "../demo-data";
import type { LlmClient, MemoryPage } from "../types";
import { classifyPages, passesPruneGate } from "./classify";

const fake = (response: string): LlmClient => ({ complete: async () => response });
const rejected: LlmClient = { complete: async () => { throw new Error("unavailable"); } };
const valid = JSON.stringify(demoMemoryPages.map(({ id, class: cls }) => ({ id, class: cls })));

describe("classifyPages", () => {
	it("uses every live classification and initializes keep from the class", async () => {
		const input = demoMemoryPages.map((page) => ({ ...page, class: "secret" as const, keep: true }));
		const result = await classifyPages(input, fake(valid));
		expect(result.source).toBe("live");
		expect(result.pages).toEqual(demoMemoryPages);
		expect(result.pages.map(({ id, keep }) => ({ id, expertise: keep }))).toEqual(fixtures.memoryPages);
		expect(input.every((page) => page.class === "secret" && page.keep)).toBe(true);
	});

	it.each([
		"not JSON",
		JSON.stringify(demoMemoryPages.map(({ id, class: cls }, index) => ({ id, class: index === 0 ? "unknown" : cls }))),
		JSON.stringify(demoMemoryPages.slice(1).map(({ id, class: cls }) => ({ id, class: cls }))),
		JSON.stringify(demoMemoryPages.map(({ class: cls }) => ({ id: "payment-retries", class: cls }))),
		JSON.stringify(demoMemoryPages.map(({ id, class: cls }) => ({ id, class: cls, keep: true }))),
	])("falls back on an invalid response %#", async (response) => {
		const input = demoMemoryPages.map((page) => ({ ...page, class: "secret" as const, keep: false }));
		const result = await classifyPages(input, fake(response));
		expect(result).toEqual({ pages: demoMemoryPages, source: "mock" });
		expect(result.pages).not.toBe(demoMemoryPages);
		expect(result.pages[0]).not.toBe(demoMemoryPages[0]);
	});

	it("accepts fenced classifications", async () => {
		const result = await classifyPages(demoMemoryPages, fake(` \n\`\`\`json\n${valid}\n\`\`\` `));
		expect(result).toEqual({ pages: demoMemoryPages, source: "live" });
	});

	it("falls back when the client rejects and conservatively prunes unknown pages", async () => {
		const unknown: MemoryPage = { id: "other", title: "Other", markdown: "Other", class: "expertise", keep: true };
		const result = await classifyPages([...demoMemoryPages, unknown], rejected);
		expect(result.source).toBe("mock");
		expect(result.pages.slice(0, -1)).toEqual(demoMemoryPages);
		expect(result.pages.at(-1)).toEqual({ ...unknown, class: "secret", keep: false });
	});
});

describe("passesPruneGate", () => {
	it("requires a kept page and rejects kept personal or pii pages", () => {
		expect(passesPruneGate(demoMemoryPages)).toBe(true);
		expect(passesPruneGate([])).toBe(false);
		expect(passesPruneGate(demoMemoryPages.map((page) => ({ ...page, keep: false })))).toBe(false);
		for (const cls of ["personal", "pii"] as const) {
			expect(passesPruneGate(demoMemoryPages.map((page) => page.class === cls ? { ...page, keep: true } : page))).toBe(false);
		}
	});
});
