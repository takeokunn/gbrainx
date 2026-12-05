import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Header } from "./header";
import { getDict } from "./i18n";
import { initialState, type DemoActions, type DemoState, type DemoView } from "./model";

const actions: DemoActions = {
  setLang() {}, setView() {}, restart() {}, upload() {}, toggleKeep() {},
  compile() {}, publish() {}, buy() {}, resetAgent() {},
};

function render(state: DemoState): string {
  const view: DemoView = { state, t: getDict(state.lang), actions };
  return renderToStaticMarkup(<Header view={view} />);
}

describe("Header", () => {
  it.each([
    ["initial", {}, 0],
    ["verifying", { fPhase: 4 }, 0],
    ["verified", { fPhase: 5 }, 1],
    ["published", { fPhase: 5, published: true }, 2],
    ["mounting without publication", { aPhase: "mounting" }, 3],
    ["running", { aPhase: "running" }, 3],
    ["solved", { aPhase: "solved" }, 4],
  ] as const)("shows progress for %s", (_name, changes, current) => {
    const html = render({ ...initialState("ja"), ...changes });
    const bars = [...html.matchAll(/<span title="([^"]+)" style="([^"]+)"><\/span>/g)];
    expect(bars).toHaveLength(4);
    bars.forEach((bar, index) => {
      expect(bar[1]).toBe(getDict("ja").steps[index]);
      expect(bar[2]).toContain(`width:${index === current ? 24 : 6}px`);
      expect(bar[2]).toContain(`background:${index < current ? "#3DDC97" : index === current ? "#EDEDED" : "#2A2A2E"}`);
    });
  });

  it.each(["factory", "agent"] as const)("selects the %s tab", (selected) => {
    const html = render({ ...initialState("en"), view: selected });
    const buttons = [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)];
    expect(buttons.map((button) => [button[2], button[1]])).toEqual([
      [getDict("en").tabFactory, String(selected === "factory")],
      [getDict("en").tabAgent, String(selected === "agent")],
      ["JA", "false"],
      ["EN", "true"],
    ]);
    expect(html).toContain(`aria-label="${getDict("en").viewsLabel}"`);
    expect(html).toContain(`aria-label="${getDict("en").progressLabel}"`);
    expect(html).toContain(`aria-label="${getDict("en").restart}"`);
  });

});
