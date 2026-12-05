import dict from "./data/i18n.lp.json";

export type LpLang = "ja" | "en";
export type LpDict = (typeof dict)["ja"];

export function getLpDict(lang: LpLang): LpDict {
  return dict[lang];
}

// Only "en" switches the language; any other value keeps the Japanese default.
export function parseLang(value: string | null): LpLang {
  return value === "en" ? "en" : "ja";
}
