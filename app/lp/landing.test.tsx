import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { getLpDict, parseLang, type LpLang } from "./i18n";
import { Landing } from "./landing";

function render(lang: LpLang): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <Landing lang={lang} onLang={() => {}} />
    </MemoryRouter>,
  );
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'").replaceAll("&gt;", ">");
}

describe("parseLang", () => {
  it("returns en only for \"en\"", () => {
    expect(parseLang("en")).toBe("en");
    expect(parseLang("ja")).toBe("ja");
    expect(parseLang(null)).toBe("ja");
    expect(parseLang("fr")).toBe("ja");
  });
});

describe("Landing", () => {
  it.each(["ja", "en"] as const)("renders the 8 sections in %s", (lang) => {
    const t = getLpDict(lang);
    const html = render(lang);
    expect(html).toContain("<header");
    expect(html).toContain("<main");
    expect(html).toContain("<footer");
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain('id="how"');
    expect(html).toContain('id="safety"');
    const body = text(html);
    for (const key of ["h1a", "h1b", "frameCaption", "p1", "p2", "p3", "howTitle", "s1t", "s2t", "s3t", "n1", "nNote", "safeTitle", "safe1t", "safe2t", "endTitle", "footer"] as const) {
      expect(body).toContain(t[key]);
    }
    expect(html).toContain(`lang="${lang}"`);
    expect(html).toContain(`aria-label="${t.navLabel}"`);
  });

  it.each(["ja", "en"] as const)("links every call to action with the selected language in %s", (lang) => {
    const t = getLpDict(lang);
    const html = render(lang);
    const ctas = [...html.matchAll(/<a [^>]*?href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].filter(
      (m) => m[2] === t.ctaDemo || m[2] === t.ctaSell,
    );
    // header + hero (2) + closing
    expect(ctas).toHaveLength(4);
    for (const cta of ctas) expect(cta[1]).toBe(lang === "en" ? "/demo?lang=en" : "/demo");
  });

  it.each(["ja", "en"] as const)("renders the translated keep and prune labels in %s", (lang) => {
    const html = render(lang);
    const t = getLpDict(lang);
    expect(html).toContain(`>${t.keep}</span>   pkg-config`);
    expect(html).toContain(`>${t.prune}  customer-8812</div>`);
  });

  it("allows the narrow header to wrap without shrinking the language controls", () => {
    const html = render("en");
    expect(html).toContain(".lp-head{gap:12px;flex-wrap:wrap;height:auto}");
    expect(html).toContain(".lp-lang{flex-shrink:0}");
  });

  it("keeps subdued text readable on the landing background", () => {
    const html = render("ja");
    expect(html).toContain("color:#7B7B80");
    expect(html).not.toContain("color:#5F5F64");
    const luminance = (hex: string) => {
      const channels = hex.match(/\w\w/g)!.map((part) => {
        const value = parseInt(part, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    expect((luminance("7B7B80") + 0.05) / (luminance("0B0B0C") + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it("switches wording and the pressed language button", () => {
    const ja = render("ja");
    const en = render("en");
    expect(ja).toContain(getLpDict("ja").ctaDemo);
    expect(ja).not.toContain(getLpDict("en").ctaDemo);
    expect(en).toContain(getLpDict("en").ctaDemo);
    expect(en).not.toContain(getLpDict("ja").ctaDemo);
    expect(ja).toMatch(/aria-pressed="true"[^>]*>JA</);
    expect(en).toMatch(/aria-pressed="true"[^>]*>EN</);
  });

  it("keeps numbers, command and pack name untranslated", () => {
    for (const lang of ["ja", "en"] as const) {
      const body = text(render(lang));
      for (const fixed of ["0 → 3/3", "1.2s", "$0.50", "90%", "claude mcp add gbrainx -- npx -y gbrainx-mcp", "NixOS Native C-Lib Linking Fix"]) {
        expect(body).toContain(fixed);
      }
    }
  });
});
