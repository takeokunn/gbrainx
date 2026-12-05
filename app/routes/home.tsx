import { getLpDict, parseLang } from "../lp/i18n";
import { Landing } from "../lp/landing";
import { useLpLanguage } from "../lp/use-lp-language";
import type { Route } from "./+types/home";

export function meta({ location }: Route.MetaArgs) {
  const t = getLpDict(parseLang(new URLSearchParams(location.search).get("lang")));
  return [
    { title: `GbrainX | ${t.h1a} ${t.h1b}` },
    { name: "description", content: t.pD },
  ];
}

export default function Home() {
  const [lang, setLang] = useLpLanguage();
  return <Landing lang={lang} onLang={setLang} />;
}
