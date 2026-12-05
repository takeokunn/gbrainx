import { expect, it, vi } from "vitest";

vi.mock("./data/i18n.lp.json", () => ({
  default: { en: { missing: "English", translated: "English" }, ja: { translated: "日本語" } },
}));

import { getLpDict } from "./i18n";

it("uses English for keys missing from Japanese", () => {
  expect(getLpDict("ja")).toMatchObject({ missing: "English", translated: "日本語" });
});
