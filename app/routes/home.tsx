import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { getLpDict, parseLang } from "../lp/i18n";
import { Landing } from "../lp/landing";
import type { Route } from "./+types/home";

export function meta({ location }: Route.MetaArgs) {
  const t = getLpDict(parseLang(new URLSearchParams(location.search).get("lang")));
  return [
    { title: `GbrainX | ${t.eyebrow}` },
    { name: "description", content: t.sub },
  ];
}

export default function Home() {
  const [params] = useSearchParams();
  const [lang, setLang] = useState(() => parseLang(params.get("lang")));
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <Landing lang={lang} onLang={setLang} />;
}
