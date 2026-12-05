import type { Lang } from "./model";
import dict from "./data/i18n.demo.json";

const accessibility = {
  ja: { title: "GbrainX デモ", language: "言語" },
  en: { title: "GbrainX demo", language: "Language" },
} as const;

export type Dict = (typeof dict)["ja"] & { title: string; language: string };

function withFallback(fallback: unknown, value: unknown): unknown {
  if (value == null) return fallback;
  if (Array.isArray(fallback) && Array.isArray(value)) {
    return fallback.map((item, index) => withFallback(item, value[index]));
  }
  return value;
}

export function getDict(lang: Lang): Dict {
  const copy = lang === "en" ? dict.en : Object.fromEntries(
    Object.entries(dict.en).map(([key, value]) => [key, withFallback(value, (dict.ja as Record<string, unknown>)[key])]),
  ) as (typeof dict)["ja"];
  return { ...copy, ...accessibility[lang] };
}

// Fills "{n}" and "{id}" in a dictionary string.
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}
