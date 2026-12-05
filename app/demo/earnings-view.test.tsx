import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EarningsView } from "./earnings-view";
import { getDict } from "./i18n";
import { demoEarningsData } from "./display-data";
import { PACK, initialState, type DemoView, type Lang } from "./model";

function render(lang: Lang, tPhase: 0 | 3 | 6, published = false, custom = false, showTestData = true, direct = false) {
  const noop = vi.fn();
  const view: DemoView = {
    state: { ...initialState(lang), view: "earnings", tPhase, published },
    t: getDict(lang),
    actions: { setLang: noop, setView: noop, restart: noop, upload: noop, toggleKeep: noop, reviewParagraph: noop, compile: noop, publish: noop, play: noop, importPack: noop, resetAgent: noop },
  };
  const data = demoEarningsData(view);
  if (custom) {
    data.balance = "$99.00";
    data.pages = [{ name: "custom-page", count: 7 }];
    data.activity = [{ description: "custom activity", pages: ["custom-page"] }];
    data.packs = [];
  }
  return renderToStaticMarkup(direct
    ? <EarningsView t={view.t} onGoFactory={noop} data={data} showTestData={showTestData} />
    : <EarningsView view={view} data={data} showTestData={showTestData} />);
}

describe.each(["ja", "en"] as const)("earnings (%s)", (lang) => {
  const t = getDict(lang);
  it("omits the demo label for real earnings", () => {
    const html = render(lang, 0, true, true, false);
    expect(html).not.toContain(t.testData);
    expect(html).toContain(t.period);
    expect(html).toContain("$99.00");
  });
  it("accepts real earnings without demo state", () => {
    const html = render(lang, 0, true, true, false, true);
    expect(html).toContain(t.earnTitle);
    expect(html).not.toContain(t.testData);
  });
  it("renders supplied earnings rather than the seed", () => {
    const html = render(lang, 0, true, true);
    expect(html).toContain("$99.00");
    expect(html).toContain("custom-page");
    expect(html).toContain("custom activity");
    expect(html).not.toContain(PACK.title);
  });
  it.each([
    [0, "$13.36", "86", "91%", "$47.88"],
    [3, "$13.81", "87", "90%", "$48.33"],
    [6, "$13.81", "87", "91%", "$48.33"],
  ] as const)("shows seed and demo transaction at phase %i", (phase, balance, uses, rate, earned) => {
    const html = render(lang, phase, true);
    for (const value of [t.testData, balance, uses, rate, earned, PACK.title, t.privacy, "90%", "10%", "stripe-idempotency", "webhook-dedupe"]) expect(html).toContain(value);
    for (const value of [t.today, t.actPages, t.statusNew, t.evalShort]) expect(html).toContain(value);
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
