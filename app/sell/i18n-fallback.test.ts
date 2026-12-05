import { expect, it, vi } from "vitest";

vi.mock("./i18n.json", () => ({
  default: { en: { missing: "English", translated: "English" }, ja: { translated: "日本語" } },
}));

import { sellerCopy } from "./seller";

it("uses English for keys missing from Japanese", () => {
  expect(sellerCopy("ja")).toMatchObject({ missing: "English", translated: "日本語" });
});
