import type { Lang } from "./model";
import dict from "./data/i18n.demo.json";

export type Dict = (typeof dict)["ja"];

export function getDict(lang: Lang): Dict {
  return dict[lang];
}

// Fills "{n}" and "{id}" in a dictionary string.
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}
