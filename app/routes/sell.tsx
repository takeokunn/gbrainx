import { Seller, sellerCopy } from "../sell/seller";
import { parseLang } from "../lp/i18n";
import { useLpLanguage } from "../lp/use-lp-language";

export function meta({ location }: { location: { search: string } }) {
  const lang = parseLang(new URLSearchParams(location.search).get("lang"));
  const t = sellerCopy(lang);
  return [{ title: `GbrainX | ${t.h1a} ${t.h1b}` }, { name: "description", content: t.pD }];
}

export default function Sell() {
  const [lang, setLang] = useLpLanguage();
  return <Seller lang={lang} onLang={setLang} />;
}
