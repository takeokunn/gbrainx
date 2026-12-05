import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import Demo, { demoDataAttributes, meta, parseDemoParams } from "../../routes/demo";

describe("demo URL and attributes", () => {
  it.each([["", "en", "GbrainX demo"], ["?lang=ja", "ja", "GbrainX デモ"], ["?lang=fr", "en", "GbrainX demo"]] as const)("renders the language for %s", (search, lang, title) => {
    const html = renderToString(<MemoryRouter initialEntries={[`/demo${search}`]}><Demo /></MemoryRouter>);
    expect(html).toContain(`lang="${lang}"`);
    expect(meta({ location: { search } })[0].title).toBe(title);
  });
  it("validates mode and session", () => {
    expect(parseDemoParams(new URLSearchParams())).toEqual({ mode: "mock", session: "demo" });
    expect(parseDemoParams(new URLSearchParams("mode=live&session=a_B-9"))).toEqual({ mode: "live", session: "a_B-9" });
    for (const session of ["", "a/b", "a".repeat(129)]) {
      expect(parseDemoParams(new URLSearchParams({ mode: "invalid", session }))).toEqual({ mode: "mock", session: "demo" });
    }
    expect(parseDemoParams(new URLSearchParams({ session: "a".repeat(128) })).session).toHaveLength(128);
  });

  it.each(["mock", "live"] as const)("renders requested %s mode and source", (mode) => {
    const html = renderToString(<MemoryRouter initialEntries={[`/demo?mode=${mode}`]}><Demo /></MemoryRouter>);
    expect(html).toContain(`data-mode="${mode}"`);
    expect(html).toContain(`data-source="${mode}"`);
    expect(html).not.toContain("data-fallback=");
  });

  it("exposes the components that fell back while preserving requested mode", () => {
    expect(demoDataAttributes("live", "mock", ["job", "session"])).toEqual({
      "data-mode": "live", "data-source": "mock", "data-fallback": "job,session",
    });
  });
});
