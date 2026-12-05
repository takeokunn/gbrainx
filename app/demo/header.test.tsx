import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Header } from "./header";
import { getDict } from "./i18n";
import { initialState, type DemoActions, type DemoState, type DemoView } from "./model";

const actions: DemoActions = {
  setLang() {}, setView() {}, restart() {}, upload() {}, toggleKeep() {}, reviewParagraph() {},
  compile() {}, publish() {}, play() {}, importPack() {}, resetAgent() {},
};

function render(state: DemoState): string {
  const view: DemoView = { state, t: getDict(state.lang), actions };
  return renderToStaticMarkup(<Header view={view} />);
}

describe("Header", () => {
  it.each([["ja", "/?lang=ja"], ["en", "/"]] as const)("links the %s logo to the matching home language", (lang, href) => {
    const html = render(initialState(lang));
    expect(html).toMatch(new RegExp(`<a href="${href.replace("?", "\\?")}"[^>]*>.*GbrainX</span></a>`));
  });
  it.each([["ja", "/?lang=ja"], ["en", "/"]] as const)("links the app %s logo to the matching home language", (lang, href) => {
    const app = { view: "factory" as const, lang, current: 0, setView() {}, setLang() {}, restart() {}, resetDisabled: false, undoLabel: "Undo", restartLabel: "Reset" };
    const html = renderToStaticMarkup(<Header app={app} t={getDict(lang)} />);
    expect(html).toMatch(new RegExp(`<a href="${href.replace("?", "\\?")}"[^>]*>.*GbrainX</span></a>`));
  });
  it.each(["factory", "agent", "earnings"] as const)("shows the app step %s as a non-clickable indicator", (view) => {
    const app = { view, lang: "en" as const, current: 0, setLang() {}, restart() {}, resetDisabled: false, undoLabel: "Undo", restartLabel: "Reset" };
    const html = renderToStaticMarkup(<Header app={app} t={getDict("en")} />);
    const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)![1];
    expect(nav).not.toContain("<button");
    expect(nav).not.toContain("role=");
    const steps = [...nav.matchAll(/<span class="demo-tab"([^>]*)>([^<]+)<\/span>/g)];
    expect(steps).toHaveLength(3);
    const current = steps.filter((step) => step[1].includes('aria-current="step"'));
    expect(current).toHaveLength(1);
    expect(current[0][2]).toBe(getDict("en")[view === "factory" ? "tabFactory" : view === "agent" ? "tabAgent" : "tabEarn"]);
  });
  it.each([
    ["initial", {}, 0],
    ["verifying", { fPhase: 4 }, 0],
    ["verified", { fPhase: 5 }, 1],
    ["published", { fPhase: 5, published: true }, 2],
    ["purchased without publication", { tPhase: 3 }, 0],
    ["published and playing", { published: true, tPhase: 4 }, 2],
    ["solved", { tPhase: 6 }, 3],
    ["earnings seen", { tPhase: 6, earnSeen: true }, 4],
  ] as const)("shows progress for %s", (_name, changes, current) => {
    const html = render({ ...initialState("ja"), ...changes });
    const bars = [...html.matchAll(/<span title="([^"]+)" style="([^"]+)"><\/span>/g)];
    expect(bars).toHaveLength(4);
    bars.forEach((bar, index) => {
      expect(bar[1]).toBe(getDict("ja").steps[index]);
      expect(bar[2]).toContain(`width:${index === current ? 24 : 6}px`);
      expect(bar[2]).toContain(`background:${index < current ? "#6EE7B7" : index === current ? "#FFFFFF" : "#2B4A6B"}`);
    });
  });

  it.each(["factory", "agent", "earnings"] as const)("selects the %s tab", (selected) => {
    const html = render({ ...initialState("en"), view: selected });
    const buttons = [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)];
    expect(buttons.map((button) => [button[2], button[1]])).toEqual([
      [getDict("en").tabFactory, String(selected === "factory")],
      [getDict("en").tabAgent, String(selected === "agent")],
      [getDict("en").tabEarn, String(selected === "earnings")],
      ["EN", "true"],
      ["JA", "false"],
    ]);
    expect(html).toContain(`aria-label="${getDict("en").viewsLabel}"`);
    expect(html).toContain(`aria-label="${getDict("en").progressLabel}"`);
    expect(html).toContain(`role="img" aria-label="${getDict("en").progressLabel}"`);
    expect(html).toContain(`aria-label="${getDict("en").restart}"`);
  });

  it("passes the selected values to actions and no event to restart", () => {
    const callbacks = { ...actions, setView: vi.fn(), setLang: vi.fn(), restart: vi.fn() };
    const view = { state: initialState("ja"), t: getDict("ja"), actions: callbacks };
    const buttons: Array<(event: object) => void> = [];
    const visit = (node: ReactNode) => {
      Children.forEach(node, (child) => {
        if (!isValidElement<{ children?: ReactNode; onClick?: (event: object) => void }>(child)) return;
        if (child.type === "button" && child.props.onClick) buttons.push(child.props.onClick);
        visit(child.props.children);
      });
    };
    visit(Header({ view }));
    expect(buttons).toHaveLength(6);
    for (const button of buttons) button({});
    expect(callbacks.setView.mock.calls).toEqual([["factory"], ["agent"], ["earnings"]]);
    expect(callbacks.setLang.mock.calls).toEqual([["en"], ["ja"]]);
    expect(callbacks.restart.mock.calls).toEqual([[]]);
  });
});
