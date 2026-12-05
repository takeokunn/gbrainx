import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgentView } from "./agent-view";
import { getDict } from "./i18n";
import { demoTerminalData } from "./terminal-data";
import { PACK, SESSION, initialState, type DemoView, type Lang } from "./model";

function render(lang: Lang, tPhase: 0 | 1 | 2 | 3 | 4 | 5 | 6, customRows = false) {
  const noop = vi.fn();
  const view: DemoView = {
    state: { ...initialState(lang), view: "agent", tPhase },
    t: getDict(lang),
    actions: { setLang: noop, setView: noop, restart: noop, upload: noop, toggleKeep: noop, compile: noop, publish: noop, play: noop, resetAgent: noop },
  };
  const data = demoTerminalData(view.t, tPhase);
  if (customRows) data.rows = [{ phase: 0, content: "A live session line" }];
  return renderToStaticMarkup(<AgentView view={view} data={data} />).replaceAll("&amp;", "&");
}

describe.each(["ja", "en"] as const)("Claude Code session (%s)", (lang) => {
  const t = getDict(lang);
  it("renders supplied session rows instead of fixed demo rows", () => {
    const html = render(lang, 0, true);
    expect(html).toContain("A live session line");
    expect(html).not.toContain(SESSION.searchQuery);
  });
  it.each([0, 1, 2, 3, 4, 5, 6] as const)("renders only rows reached at phase %i", (phase) => {
    const html = render(lang, phase);
    expect(html).toContain(phase === 6 ? t.hintSolved : t.hintStuck);
    for (const text of [t.termTitle, t.prompt, t.attempt1, t.attempt2, t.fail, t.loop, t.resetAgent]) expect(html).toContain(text);
    for (let row = 1; row <= 6; row++) expect(html.includes(`data-t-phase="${row}"`)).toBe(row <= phase);
    expect(html).toContain(phase >= 3 ? SESSION.budget.after : SESSION.budget.before);
    expect(html).toContain(phase >= 4 ? PACK.title : t.none);
    expect(html.includes(t.toEarn)).toBe(phase === 6);
    expect(html).toContain(phase === 0 ? t.play : phase === 6 ? t.replay : t.playing);
    expect(html.includes('disabled=""')).toBe(phase > 0 && phase < 6);
    expect(html).not.toMatch(/装着|gbrainx\.mount/i);
  });
  it("shows the search, purchase, load, diff and citation from fixtures", () => {
    const html = render(lang, 6);
    for (const value of [SESSION.searchQuery, PACK.slug, ...PACK.nodes, ...SESSION.diff.map((item) => item.line), t.cite]) expect(html).toContain(value);
    expect(html).toContain("gbrainx.search");
    expect(html).toContain("gbrainx.buy");
    expect(html).toContain("gbrainx.load");
    expect(html).toContain(t.done);
  });
});
