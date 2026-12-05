import { expect, it } from "vitest";
import dict from "./data/i18n.demo.json";

it("provides the same dictionary keys in both languages", () => {
  expect(Object.keys(dict.ja).sort()).toEqual(Object.keys(dict.en).sort());
  const shape = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, shape(child)]));
    return typeof value;
  };
  expect(shape(dict.ja)).toEqual(shape(dict.en));
});
