import { useSearchParams } from "react-router";
import { Seller, sellerCopy } from "../sell/seller";

export function meta({ location }: { location: { search: string } }) {
  const lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "ja";
  const t = sellerCopy(lang);
  return [{ title: `GbrainX | ${t.eyebrow}` }, { name: "description", content: t.sub }];
}

export default function Sell() {
  const [params, setParams] = useSearchParams();
  const lang = params.get("lang") === "en" ? "en" : "ja";
  return <Seller lang={lang} onLang={(nextLang) => {
    const next = new URLSearchParams(params);
    next.set("lang", nextLang);
    setParams(next);
  }} />;
}
