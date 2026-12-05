import dict from "./i18n.json";

export type Lang = "ja" | "en";
export type Dict = typeof dict.en;

// English is the base; a key missing from the Japanese dictionary falls back to English, never the reverse.
export function getT(lang: Lang): Dict {
  return lang === "ja" ? { ...dict.en, ...dict.ja } : dict.en;
}

// Fills "{name}" placeholders in a dictionary string.
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}
