import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { demoFactoryData } from "./display-data";
import { FactoryView } from "./factory-view";
import { Header } from "./header";
import { getDict } from "./i18n";
import { initialState, MEMORY_PAGES, type DemoActions, type DemoState, type DemoView, type FactoryPhase } from "./model";

// The markup of /demo is the reference the app view is built on; these snapshots pin it byte for byte.
const noop = vi.fn();
const actions: DemoActions = { setLang: noop, setView: noop, restart: noop, upload: noop, toggleKeep: noop, reviewParagraph: noop, compile: noop, publish: noop, play: noop, importPack: noop, resetAgent: noop };
const makeView = (patch: Partial<DemoState>): DemoView => ({ state: { ...initialState(patch.lang ?? "en"), ...patch }, t: getDict(patch.lang ?? "en"), actions });

const cases: [string, Partial<DemoState>][] = [];
for (const lang of ["en", "ja"] as const) {
  cases.push([`${lang} initial`, { lang }]);
  cases.push([`${lang} loaded, review pending`, { lang, loaded: true }]);
  for (const review of ["keep", "drop"] as const) cases.push([`${lang} loaded, review ${review}`, { lang, loaded: true, review }]);
  for (const fPhase of [0, 1, 2, 3, 4, 5] as FactoryPhase[]) cases.push([`${lang} fPhase ${fPhase}`, { lang, loaded: true, review: "keep", fPhase }]);
  cases.push([`${lang} toggled chip`, { lang, loaded: true, review: "keep", keep: { ...initialState(lang).keep, [MEMORY_PAGES[0].id]: !initialState(lang).keep[MEMORY_PAGES[0].id] } }]);
  cases.push([`${lang} published`, { lang, loaded: true, review: "keep", fPhase: 5, published: true }]);
}

describe("demo markup", () => {
  it.each(cases)("FactoryView: %s", (_name, patch) => {
    const view = makeView(patch);
    expect(renderToStaticMarkup(<FactoryView view={view} data={demoFactoryData(view)} />)).toMatchSnapshot();
  });
  it.each(["en", "ja"] as const)("Header: %s", (lang) => {
    for (const view of ["factory", "agent", "earnings"] as const) expect(renderToStaticMarkup(<Header view={makeView({ lang, view })} />)).toMatchSnapshot(view);
    for (const fPhase of [0, 5] as FactoryPhase[]) expect(renderToStaticMarkup(<Header view={makeView({ lang, fPhase })} />)).toMatchSnapshot(`phase ${fPhase}`);
  });
});
