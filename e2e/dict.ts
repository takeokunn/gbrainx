import { readFileSync } from "node:fs";

// UI strings are read from the app's own dictionaries so tests do not hardcode copy.
type DemoJson = typeof import("../app/demo/data/i18n.demo.json");
type LpJson = typeof import("../app/lp/data/i18n.lp.json");
type FixturesJson = typeof import("../app/demo/data/fixtures.json");

export type Lang = "ja" | "en";

function load<T>(relative: string): T {
	return JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8")) as T;
}

const demo = load<DemoJson>("../app/demo/data/i18n.demo.json");
const lp = load<LpJson>("../app/lp/data/i18n.lp.json");
export const fixtures = load<FixturesJson>("../app/demo/data/fixtures.json");

export const demoDict = (lang: Lang) => demo[lang];
export const lpDict = (lang: Lang) => lp[lang];

export function fmt(template: string, vars: Record<string, string | number>): string {
	return template.replace(/\{(\w+)\}/g, (match, key: string) =>
		key in vars ? String(vars[key]) : match,
	);
}
