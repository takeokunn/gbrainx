import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Seller, sellerCopy, type SellerLang } from "./seller";
import { meta } from "../routes/sell";

describe("seller landing page", () => {
  it("has matching dictionary keys for both languages", () => {
    expect(Object.keys(sellerCopy("ja")).sort()).toEqual(Object.keys(sellerCopy("en")).sort());
  });
  it("shows language buttons in EN, JA order", () => {
    const html = renderToStaticMarkup(<Seller lang="en" onLang={() => {}} />);
    expect(html).toMatch(/aria-pressed="true">EN<\/button><button[^>]*aria-pressed="false">JA<\/button>/);
  });
  it.each([
    ["ja", "GBrain 公式リポジトリ（Garry Tan 氏作）の README より"],
    ["en", "From the official GBrain README, by Garry Tan"],
  ] as const)("renders the GBrain attribution in %s", (lang, attribution) => {
    expect(renderToStaticMarkup(<Seller lang={lang} onLang={() => {}} />)).toContain(attribution);
  });
  it.each(["ja", "en"] as const)("renders the sections and navigation in %s", (lang: SellerLang) => {
    const t = sellerCopy(lang);
    const html = renderToStaticMarkup(<Seller lang={lang} onLang={() => {}} />);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toMatch(new RegExp(`^<div class="sell" lang="${lang}"`));
    for (const key of ["h1a", "h1b", "pT", "sT", "howTitle", "s1t", "s2t", "s3t", "s4t", "safeTitle", "k1t", "k2t", "k3t", "footer"] as const) expect(html).toContain(t[key]);
    expect(html).not.toContain("undefined");
    expect(html).not.toMatch(/装着|\bmount(?:ed|ing)?\b/i);
    expect(html).toContain(t.f3d);
    expect(html).toContain(t.gbBody);
    expect(html.match(/href="https:\/\/github\.com\/garrytan\/gbrain"/g)).toHaveLength(1);
    expect(html).not.toContain(t.sub);
    expect(html).not.toContain(t.eyebrow);
    expect(html).toContain(t.s4d);
    expect(html.match(new RegExp(`>${t.ctaVideo}</button>`, "g"))).toHaveLength(2);
    expect(html).toContain(`href="/demo?lang=${lang}"`);
    expect(html).toContain(`href="/?lang=${lang}"`);
    expect(html).toContain(`aria-pressed="true">${lang.toUpperCase()}</button>`);
  });
  it("uses the requested language in metadata", () => {
    expect(meta({ location: { search: "?lang=en" } })[1].content).toBe(sellerCopy("en").sub);
    expect(meta({ location: { search: "?lang=ja" } })[1].content).toBe(sellerCopy("ja").sub);
    expect(meta({ location: { search: "" } })[1].content).toBe(sellerCopy("en").sub);
    expect(meta({ location: { search: "?lang=fr" } })[1].content).toBe(sellerCopy("en").sub);
  });
});
