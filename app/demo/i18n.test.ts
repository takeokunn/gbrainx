import { expect, it } from "vitest";
import dict from "./data/i18n.demo.json";

it("provides the same dictionary keys in both languages", () => {
  expect(Object.keys(dict.ja).sort()).toEqual(Object.keys(dict.en).sort());
  expect(Object.keys(dict.ja.status).sort()).toEqual(Object.keys(dict.en.status).sort());
});
