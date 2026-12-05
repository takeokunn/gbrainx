import { useSearchParams } from "react-router";
import { parseLang, type LpLang } from "./i18n";

export function useLpLanguage(): [LpLang, (lang: LpLang) => void] {
  const [params, setParams] = useSearchParams();
  const lang = parseLang(params.get("lang"));
  const setLang = (nextLang: LpLang) => {
    const next = new URLSearchParams(params);
    next.set("lang", nextLang);
    setParams(next);
  };
  return [lang, setLang];
}
