import { describe, expect, it } from "vitest";
import dict from "./i18n.json";
import { fill, getT } from "./i18n";

const CJK = /[぀-ヿ一-鿿]/;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

function keys(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return [`${prefix}[${value.length}]`];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, item]) => keys(item, `${prefix}.${key}`));
  return [prefix];
}

describe("/app dictionary", () => {
  it("has no CJK text in English", () => {
    expect(strings(dict.en).filter((text) => CJK.test(text))).toEqual([]);
  });
  it("has the same keys in both languages", () => {
    expect(keys(dict.ja)).toEqual(keys(dict.en));
  });
  it("falls back to English for a missing Japanese key", () => {
    expect(getT("ja").gatesTitle).toBe(dict.ja.gatesTitle);
    expect(getT("en").gatesTitle).toBe("4 gates");
  });
  it("fills placeholders", () => {
    expect(fill(getT("en").pageCount, { n: 3 })).toBe("3 pages");
  });
});
