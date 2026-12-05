import { useSearchParams } from "react-router";
import { Seller, sellerCopy } from "../sell/seller";
import { parseLang } from "../lp/i18n";

export function meta({ location }: { location: { search: string } }) {
  const lang = parseLang(new URLSearchParams(location.search).get("lang"));
  const t = sellerCopy(lang);
  return [{ title: `GbrainX | ${t.eyebrow}` }, { name: "description", content: t.sub }];
}

export default function Sell() {
  const [params, setParams] = useSearchParams();
  const lang = parseLang(params.get("lang"));
  return <Seller lang={lang} onLang={(nextLang) => {
    const next = new URLSearchParams(params);
    next.set("lang", nextLang);
    setParams(next);
  }} />;
}
