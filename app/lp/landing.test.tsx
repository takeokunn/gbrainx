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

  it.each(["ja", "en"] as const)("links every call to action to /demo in %s", (lang) => {
    const t = getLpDict(lang);
    const html = render(lang);
    const ctas = [...html.matchAll(/<a [^>]*?href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].filter(
      (m) => m[2] === t.ctaDemo || m[2] === t.ctaSell,
    );
    // header + hero (2) + closing
    expect(ctas).toHaveLength(4);
    for (const cta of ctas) expect(cta[1]).toBe("/demo");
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
