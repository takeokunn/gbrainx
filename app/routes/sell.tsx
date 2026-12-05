import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Seller, sellerCopy, type SellerLang } from "../sell/seller";

export function meta({ location }: { location: { search: string } }) {
  const lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "ja";
  const t = sellerCopy(lang);
  return [{ title: `GbrainX | ${t.eyebrow}` }, { name: "description", content: t.sub }];
}

export default function Sell() {
  const [params] = useSearchParams();
  const [lang, setLang] = useState<SellerLang>(() => params.get("lang") === "en" ? "en" : "ja");
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <Seller lang={lang} onLang={setLang} />;
}
