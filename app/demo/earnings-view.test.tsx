import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EarningsView } from "./earnings-view";
import { getDict } from "./i18n";
import { PACK, initialState, type DemoView, type Lang } from "./model";

function render(lang: Lang, tPhase: 0 | 3 | 6, published = false) {
  const noop = vi.fn();
  const view: DemoView = {
    state: { ...initialState(lang), view: "earnings", tPhase, published },
    t: getDict(lang),
    actions: { setLang: noop, setView: noop, restart: noop, upload: noop, toggleKeep: noop, compile: noop, publish: noop, play: noop, resetAgent: noop },
  };
  return renderToStaticMarkup(<EarningsView view={view} />);
}

describe.each(["ja", "en"] as const)("earnings (%s)", (lang) => {
  const t = getDict(lang);
  it.each([
    [0, "$13.36", "86", "91%", "$47.88"],
    [3, "$13.81", "87", "90%", "$48.33"],
    [6, "$13.81", "87", "91%", "$48.33"],
  ] as const)("shows seed and demo transaction at phase %i", (phase, balance, uses, rate, earned) => {
    const html = render(lang, phase, true);
    for (const value of [t.testData, balance, uses, rate, earned, PACK.title, t.privacy, "90%", "10%", "stripe-idempotency", "webhook-dedupe"]) expect(html).toContain(value);
    expect(html.includes(`+${PACK.authorShare} · ${t.justNow}`)).toBe(phase >= 3);
    expect(html.includes(t.resRun)).toBe(phase === 3);
    expect(html).not.toMatch(/装着|gbrainx\.mount/i);
  });
  it("shows the prompt to publish before a listing exists", () => {
    const html = render(lang, 0);
    expect(html).toContain(t.noPack);
    expect(html).toContain(t.goFactoryBtn);
    expect(html.match(/<tbody>(.*?)<\/tbody>/)?.[1]).not.toContain(PACK.title);
  });
});
