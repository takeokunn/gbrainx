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
  const ja = dict.ja as unknown as { memTitle?: string; dist: (string | undefined)[][] };
  const title = ja.memTitle;
  const field = ja.dist[0][0];
  try {
    delete ja.memTitle;
    ja.dist[0][0] = undefined;
    expect(getDict("ja").memTitle).toBe(dict.en.memTitle);
    expect(getDict("ja").dist[0][0]).toBe(dict.en.dist[0][0]);
  } finally {
    ja.memTitle = title;
    ja.dist[0][0] = field;
  }
});
