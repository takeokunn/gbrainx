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
    expect(html).toContain(AGENT.error);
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
    expect(html).toContain("[[nixos-stdenv]]");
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
    expect(html).toContain(t.a3Done);
    expect(html).toContain(AGENT.attempt3Seconds);
    expect(html).not.toContain(t.a3Run);
    expect(buyButton(html)).toContain(t.swapped);
    expect(buyButton(html)).toContain("disabled");
    expect(html).toContain(t.live);
    expect(html).toContain(t.cite);
  });
});
