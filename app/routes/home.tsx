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
  const [params, setParams] = useSearchParams();
  const lang = parseLang(params.get("lang"));
  return <Landing lang={lang} onLang={(nextLang) => {
    const next = new URLSearchParams(params);
    next.set("lang", nextLang);
    setParams(next);
  }} />;
}
