import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FactoryView } from "./factory-view";
import { getDict } from "./i18n";
import { demoFactoryData } from "./display-data";
import { initialState, MEMORY_PAGES, PACK, type DemoState, type DemoView } from "./model";

function makeView(patch: Partial<DemoState> = {}, lang: "ja" | "en" = "ja"): DemoView {
  const noop = vi.fn();
  return {
    state: { ...initialState(lang), ...patch },
    t: getDict(lang),
    actions: {
      setLang: noop,
      setView: noop,
      restart: noop,
      upload: noop,
      toggleKeep: noop,
      reviewParagraph: noop,
      compile: noop,
      publish: noop,
      play: noop,
      importPack: noop,
      resetAgent: noop,
    },
  };
}

const render = (patch: Partial<DemoState> = {}, lang: "ja" | "en" = "ja") =>
  renderToStaticMarkup(<FactoryView view={makeView({ ...(patch.fPhase ? { review: "keep" } : {}), ...patch }, lang)} data={demoFactoryData(makeView({ ...(patch.fPhase ? { review: "keep" } : {}), ...patch }, lang))} />);

const t = getDict("ja");
const card = (html: string, name: string) =>
  html.match(new RegExp(`<section data-card="${name}"[^>]*>`))?.[0] ?? "";
const gate = (html: string, i: number) =>
  html.match(new RegExp(`data-gate="${i}" data-status="(\\w+)"`))?.[1];

it("renders supplied chips and gate results", () => {
  const view = makeView({ loaded: true, fPhase: 5 });
  const data = demoFactoryData(view);
  data.chips = [{ ...data.chips[0], id: "custom-page" }];
  data.gates = data.gates.map((item, index) => index === 0 ? { ...item, stat: "custom-result" } : item);
  const html = renderToStaticMarkup(<FactoryView view={view} data={data} />);
  expect(html).toContain("custom-page");
  expect(html).toContain("custom-result");
  expect(html).not.toContain(`aria-label="${MEMORY_PAGES[1].id} を枝刈り"`);
});

describe("FactoryView before upload", () => {
  const html = render();
  it("shows the upload button and ~/brain, no chips, no kept count", () => {
    expect(html).toContain(t.upload);
    expect(html).toContain("~/brain");
    expect(html).not.toContain("aria-pressed");
    expect(html).not.toContain("/ 8 件");
  });
  it("shows four idle gates, the compile button, and the dashed pack placeholder", () => {
    expect([1, 2, 3, 4].map((i) => gate(html, i))).toEqual(Array(4).fill("idle"));
    expect(html).toContain(t.compile);
    expect(html).toContain('data-pack="placeholder"');
    expect(html).toContain(t.packPlaceholder);
    expect(html).not.toContain(t.publish);
  });
  it("dims the three result cards to 35%", () => {
    for (const name of ["graph", "scrub", "eval"]) {
      expect(card(html, name)).toContain("opacity:0.35");
    }
  });
});

describe("FactoryView after upload", () => {
  const html = render({ loaded: true });
  it("shows eight chips with aria-pressed and the kept count", () => {
    expect(html.match(/class="fv-chip" aria-pressed="/g)).toHaveLength(8);
    expect(html).toContain("3 / 8 件を保持");
    expect(html).not.toContain("~/brain");
    for (const page of MEMORY_PAGES) expect(html).toContain(`>${page.id}</button>`);
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>.*?stripe-idempotency<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>.*?acme-checkout<\/button>/);
    expect(html).toContain(`aria-label="${t.prune.replace("{id}", "stripe-idempotency")}"`);
  });
  it("keeps the chip name fixed when its pressed state changes", () => {
    const keep = { ...initialState("ja").keep, "stripe-idempotency": false, "acme-checkout": true };
    const toggled = render({ loaded: true, keep });
    expect(toggled).toMatch(/<button[^>]*aria-pressed="false"[^>]*>.*?stripe-idempotency<\/button>/);
    expect(toggled).toMatch(/<button[^>]*aria-pressed="true"[^>]*>.*?acme-checkout<\/button>/);
  });
  it("maintains contrast for pruned chip text", () => {
    const button = html.match(/<button[^>]*aria-pressed="false"[^>]*>/)?.[0] ?? "";
    const foreground = button.match(/(?:^|;)color:(#[0-9A-F]{6})/)?.[1] ?? "";
    const background = html.match(/background:(#FFFFFF)/)?.[1] ?? "";
    const luminance = (hex: string) => {
      const channels = [1, 3, 5].map((i) => {
        const value = parseInt(hex.slice(i, i + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    expect(foreground).toMatch(/^#[0-9A-F]{6}$/);
    expect(background).toBe("#FFFFFF");
    expect((luminance(background) + 0.05) / (luminance(foreground) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
  it("styles kept chips green and pruned chips dashed with strikethrough", () => {
    const chips = html.match(/<button[^>]*aria-pressed[^>]*>/g) ?? [];
    expect(chips.filter((c) => c.includes("border:1px solid #9FDCBF"))).toHaveLength(3);
    expect(chips.filter((c) => c.includes("border:1px dashed #DCE5F0"))).toHaveLength(5);
    expect(chips.filter((c) => c.includes("text-decoration:line-through"))).toHaveLength(5);
  });
  it("shows the legend", () => {
    expect(html).toContain(t.legendKeep);
    expect(html).toContain(t.legendPrune);
  });
  it("enables the chips", () => {
    expect(html.match(/<button[^>]*aria-pressed[^>]*>/g)?.some((c) => c.includes("disabled"))).toBe(
      false,
    );
    expect(html).toContain(t.needReview);
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>先に要確認/);
  });
});

describe("FactoryView during verification", () => {
  it.each([1, 2, 3, 4] as const)("fPhase %i: busy button, disabled chips, running gate", (fPhase) => {
    const html = render({ loaded: true, fPhase });
    expect(html).toContain(t.verifying);
    expect(html).not.toContain(`>${t.compile}<`);
    expect(gate(html, fPhase)).toBe("running");
    expect(html).toContain(t.running);
    expect(html.match(/<button[^>]*aria-pressed="[^"]*"[^>]*disabled=""/g)).toHaveLength(8);
    expect(html).toContain('data-pack="placeholder"');
    expect(html).toContain("opacity:0.6");
  });
  it("fPhase 1: no passed gate, bar at 3px, placeholder score", () => {
    const html = render({ loaded: true, fPhase: 1 });
    expect([1, 2, 3, 4].map((i) => gate(html, i))).toEqual(["running", "idle", "idle", "idle"]);
    expect(html).toContain(t.evalStages[0][0]);
  });
  it("fPhase 2: gate 1 passed with kept count", () => {
    const html = render({ loaded: true, fPhase: 2 });
    expect([1, 2].map((i) => gate(html, i))).toEqual(["passed", "running"]);
    expect(html).toContain("3ページ保持");
    expect(card(html, "graph")).toContain("opacity:0.35");
  });
  it("fPhase 3: graph card at 100%, other cards still dim", () => {
    const html = render({ loaded: true, fPhase: 3 });
    expect(card(html, "graph")).toContain("opacity:1");
    expect(card(html, "scrub")).toContain("opacity:0.35");
    expect(card(html, "eval")).toContain("opacity:0.35");
    expect(html).toContain(t.distMeta);
  });
  it("fPhase 4: scrub and eval cards at 100%, bar still 3px", () => {
    const html = render({ loaded: true, fPhase: 4 });
    expect(card(html, "scrub")).toContain("opacity:1");
    expect(card(html, "eval")).toContain("opacity:1");
    expect(gate(html, 4)).toBe("running");
    expect(html).toContain(t.evalStages[3][0]);
    expect(html).toContain("4件除去");
  });
});

describe("FactoryView after verification (fPhase 5)", () => {
  const html = render({ loaded: true, fPhase: 5 });
  it("shows all gates passed with stats and the again button", () => {
    expect([1, 2, 3, 4].map((i) => gate(html, i))).toEqual(Array(4).fill("passed"));
    for (const stat of ["3ページ保持", "出典 100%", "4件除去", "合格"]) expect(html).toContain(stat);
    expect(html).toContain(t.again);
    expect(html).not.toContain(t.running);
  });
  it("shows the verified pack card with price and the publish button", () => {
    expect(html).toContain('data-pack="verified"');
    expect(html).toContain(t.verifiedPack);
    expect(html).toContain(PACK.title);
    expect(html).toContain(t.packLift);
    expect(html).toContain(t.packScrub);
    expect(html).toContain(`${PACK.price}<span`);
    expect(html).toContain(t.perMount);
    expect(html).toMatch(new RegExp(`<button[^>]*>${t.publish}</button>`));
    expect(html).not.toContain('data-pack="placeholder"');
  });
  it("shows the four completed evaluation stages", () => {
    for (const stage of t.evalStages) expect(html).toContain(stage[0]);
    expect(html).toContain(t.evalMetaDone);
  });
  it("renders the graph tree and the scrubbed rows", () => {
    for (const row of t.dist) expect(html).toContain(row[2]);
    for (const row of PACK.scrubbed) {
      expect(html).toContain(row.before);
      expect(html).toContain(row.after);
    }
    for (const layer of t.scrubLayers) expect(html).toContain(layer);
    expect(html).toContain(t.denyTag);
  });
});

describe("FactoryView language", () => {
  it("uses the English dictionary", () => {
    const html = render({ loaded: true, fPhase: 5 }, "en");
    expect(html).toContain("Publish and go live");
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>.*?stripe-idempotency<\/button>/);
    expect(html).toContain("3 / 8 kept");
    expect(html).toContain(getDict("en").evalMetaDone);
  });
});
