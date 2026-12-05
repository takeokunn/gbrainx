import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { getLpDict, parseLang, type LpLang } from "./i18n";
import { Landing } from "./landing";
import { meta } from "../routes/home";

function render(lang: LpLang): string {
  return renderToStaticMarkup(<MemoryRouter><Landing lang={lang} onLang={() => {}} /></MemoryRouter>);
}

describe("parseLang", () => {
  it("uses Japanese only when requested", () => {
    expect(parseLang("en")).toBe("en");
    expect(parseLang("ja")).toBe("ja");
    expect(parseLang(null)).toBe("en");
    expect(parseLang("fr")).toBe("en");
  });

  it.each([["", "en"], ["?lang=fr", "en"], ["?lang=ja", "ja"], ["?lang=en", "en"]] as const)("uses %s for metadata", (search, lang) => {
    const args = { location: { search } } as Parameters<typeof meta>[0];
    const t = getLpDict(lang);
    expect(meta(args)[0].title).toBe(`GbrainX | ${t.h1a} ${t.h1b}`);
    expect(meta(args)[1].content).toBe(t.pD);
  });
});

describe("Landing", () => {
  it("renders the Japanese registration label on every configured CTA", () => {
    vi.stubEnv("NEXT_PUBLIC_TYPEFORM_WAITLIST_ID", "test-form");
    try {
      const html = render("ja");
      expect(html.match(/先行登録する<\/button>/g)).toHaveLength(3);
      expect(html.match(/title="Typeform が開きます · 質問は 4つ"/g)).toHaveLength(3);
      expect(getLpDict("en").ctaForm).toBe("Early access");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("has matching dictionary keys for both languages", () => {
    expect(Object.keys(getLpDict("ja")).sort()).toEqual(Object.keys(getLpDict("en")).sort());
  });

  it.each(["ja", "en"] as const)("renders the translated sections in %s", (lang) => {
    const t = getLpDict(lang);
    const html = render(lang);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain(`<div class="buyer" lang="${lang}"`);
    expect(html).not.toContain("<nav");
    expect(html).toContain('aria-label="GitHub"');
    expect(html.match(/href="https:\/\/github\.com\/garrytan\/gbrain"/g)).toHaveLength(1);
    expect(html).not.toContain('class="buyer-sub"');
    for (const key of ["h1a", "h1b", "pT", "sT", "howTitle", "s1t", "s2t", "s3t", "safeTitle", "k1t", "k2t", "k3t", "footer"] as const) {
      expect(html).toContain(t[key]);
    }
    expect(html).not.toContain("undefined");
    expect(html).toContain('id="how"');
    expect(html).toContain('id="brains"');
    expect(t.brains).toHaveLength(5);
    expect(t.brains.map(brain => brain.name)).toEqual(["Ken", "Aiko", "Daniel", "Yui", "Leo"]);
    expect(html.match(/class="buyer-card buyer-brain"/g)).toHaveLength(5);
    for (const brain of t.brains) {
      expect(html).toContain(brain.name);
      expect(html).toContain(brain.price);
      expect(html).toContain(`src="/avatars/${brain.name.toLowerCase()}.svg" alt="" width="48" height="48"`);
    }
    expect(html).toContain('id="safety"');
    expect(html).toContain(`href="/demo?lang=${lang}"`);
    expect(html.match(new RegExp(`>${t.ctaVideo}</button>`, "g"))).toHaveLength(2);
    expect(html).not.toContain(`>${t.formNote}</span>`);
    expect(html).toContain(`href="/sell?lang=${lang}"`);
    expect(html).toContain("claude mcp add gbrainx -- npx -y @takeokunn/gbrainx-mcp");
    expect(html).toContain("Stripe Double-Charge Prevention");
    expect(html).toContain("$0.50");
  });

  it("switches wording and the pressed language button", () => {
    const ja = render("ja");
    const en = render("en");
    expect(ja).toContain(getLpDict("ja").ctaDemo);
    expect(en).toContain(getLpDict("en").ctaDemo);
    expect(ja).toMatch(/aria-pressed="true"[^>]*>JA</);
    expect(en).toMatch(/aria-pressed="true"[^>]*>EN</);
  });

  it("attributes the English GBrain source in the rendered copy", () => {
    const html = render("en");
    expect(html).toContain("From the official GBrain README, by Garry Tan");
    expect(html).toContain("GBrain is Garry Tan’s open-source memory.");
  });

  it("attributes the Japanese GBrain source in the rendered copy", () => {
    const html = render("ja");
    expect(html).toContain("GBrain 公式リポジトリ（Garry Tan 氏作）の README より");
    expect(html).toContain("GBrain は Garry Tan 氏のオープンソースのメモリ。");
  });
});
