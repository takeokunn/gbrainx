import dict from "./data/i18n.lp.json";

export type LpLang = "ja" | "en";
export type LpDict = (typeof dict)["ja"];

export function getLpDict(lang: LpLang): LpDict {
  return { ...dict.en, ...dict[lang] };
}

export function parseLang(value: string | null): LpLang {
  return value === "ja" ? "ja" : "en";
}
