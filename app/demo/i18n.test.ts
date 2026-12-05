import { expect, it } from "vitest";
import dict from "./data/i18n.demo.json";
import { getDict } from "./i18n";

it("provides the same dictionary keys in both languages", () => {
  expect(Object.keys(dict.ja).sort()).toEqual(Object.keys(dict.en).sort());
  const shape = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, shape(child)]));
    return typeof value;
  };
  expect(shape(dict.ja)).toEqual(shape(dict.en));
});

it("uses English for missing Japanese entries, including nested entries", () => {
  const ja = dict.ja as unknown as { title?: string; info: { stepF?: string } };
  const title = ja.title;
  const step = ja.info.stepF;
  try {
    delete ja.title;
    delete ja.info.stepF;
    expect(getDict("ja").title).toBe(dict.en.title);
    expect(getDict("ja").info.stepF).toBe(dict.en.info.stepF);
  } finally {
    ja.title = title;
    ja.info.stepF = step;
  }
});
