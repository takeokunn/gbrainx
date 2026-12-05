import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgentView } from "./agent-view";
import { getDict } from "./i18n";
import { AGENT, PACK, initialState, type AgentPhase, type DemoView, type Lang } from "./model";

function makeView(lang: Lang, aPhase: AgentPhase): DemoView {
  return {
    state: { ...initialState(lang), view: "agent", aPhase },
    t: getDict(lang),
    actions: {
      setLang: vi.fn(),
      setView: vi.fn(),
      restart: vi.fn(),
      upload: vi.fn(),
      toggleKeep: vi.fn(),
      compile: vi.fn(),
      publish: vi.fn(),
      buy: vi.fn(),
      resetAgent: vi.fn(),
    },
  };
}

const render = (lang: Lang, phase: AgentPhase) =>
  renderToStaticMarkup(<AgentView view={makeView(lang, phase)} />).replaceAll("&amp;", "&");
const buyButton = (html: string) => /<button[^>]*>(?:(?!<\/button>).)*<\/button>/.exec(html)![0];

function contrast(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((index) => {
      const value = parseInt(hex.slice(index, index + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

it("keeps muted text readable against the agent panel", () => {
  const stuck = render("en", "stuck");
  const mounting = render("en", "mounting");
  const running = render("en", "running");
  const colors = [
    /color:(#[\da-f]+)[^"]*">\+\$0\.00/i.exec(stuck)?.[1],
    /color:(#[\da-f]+)[^"]*">\$10\.00/i.exec(mounting)?.[1],
    /color:(#[\da-f]+)[^"]*">Not mounted/i.exec(stuck)?.[1],
    /color:(#[\da-f]+);transition:color 300ms/i.exec(stuck)?.[1],
    /color:(#[\da-f]+)[^"]*">([^<]*Sources[^<]*)<\/div>/i.exec(running)?.[1],
  ];
  for (const [index, color] of colors.entries()) {
    expect(color).toBeDefined();
    expect(contrast(color!, index === 4 ? "#062544" : "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  }
});

describe.each(["ja", "en"] as const)("AgentView (%s)", (lang) => {
  const t = getDict(lang);

  it("stuck", () => {
    const html = render(lang, "stuck");
    expect(html).toContain(t.status.stuck);
    expect(html).toContain(AGENT.budgetBefore);
    expect(html).not.toContain("→ $9.50");
    expect(html).toContain(AGENT.royaltyBefore);
    expect(html).toContain(t.attempt1);
    expect(html).toContain(t.attempt2);
    expect(html).toContain(t.loop);
    expect(html).toContain(AGENT.symptom);
    expect(html).not.toContain(t.attempt3);
    expect(html).toContain(PACK.title);
    expect(html).toContain(PACK.confidence);
    expect(html).toContain(t.predicted);
    expect(html).toContain(t.badgeVerified);
    expect(html).toContain(t.packLift);
    expect(html).toContain(t.packScrub);
    expect(buyButton(html)).toContain(t.buy);
    expect(buyButton(html)).not.toContain("disabled");
    expect(html).not.toContain("gbrain mount");
    expect(html).toContain(t.mountedTitle);
    expect(html).toContain(t.notMounted);
    expect(html).toContain("[[stripe-idempotency]]");
    expect(html).not.toContain(AGENT.diff[1].slice(1));
    expect(html).toContain(t.resetAgent);
  });

  it("mounting", () => {
    const html = render(lang, "mounting");
    expect(html).toContain(t.status.mounting);
    expect(html).toContain("→ $9.50");
    expect(html).toContain("line-through");
    expect(html).toContain(AGENT.royaltyAfter);
    expect(html).not.toContain(t.attempt3);
    expect(buyButton(html)).toContain(t.mounting);
    expect(buyButton(html)).toContain("disabled");
    expect(html).toContain(`gbrain mount · ${t.fetching}`);
    expect(html).toContain(t.notMounted);
    expect(html).not.toContain(t.cite);
  });

  it("running", () => {
    const html = render(lang, "running");
    expect(html).toContain(t.status.running);
    expect(html).toContain(t.attempt3);
    expect(html).toContain(t.a3Run);
    expect(html).not.toContain(t.a3Done);
    expect(buyButton(html)).toContain(t.swapped);
    expect(html).toContain(`gbrain mount · ${t.tokens}`);
    expect(html).toContain(t.live);
    for (const line of AGENT.diff) expect(html).toContain(line.slice(1));
    expect(html).toContain(t.cite);
  });

  it("solved", () => {
    const html = render(lang, "solved");
    expect(html).toContain(t.status.solved);
    expect(html).toContain(`aria-label="${t.robotLabel}"`);
    expect(html).toContain(t.a3Done);
    expect(html).not.toContain(t.a3Run);
    expect(buyButton(html)).toContain(t.swapped);
    expect(buyButton(html)).toContain("disabled");
    expect(html).toContain(t.live);
    expect(html).toContain(t.cite);
  });
});
