import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ErrorBoundary } from "./root";
import { errorMessages, getLang } from "./root-i18n";

describe("document language", () => {
  it.each([["", "ja"], ["?lang=ja", "ja"], ["?lang=en", "en"], ["?lang=fr", "ja"]] as const)(
    "selects %s as %s", (search, expected) => expect(getLang(search)).toBe(expected),
  );
});

describe("root error boundary", () => {
  it.each(["ja", "en"] as const)("renders the %s 404 text", (lang) => {
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[`/missing?lang=${lang}`]}>
      <ErrorBoundary params={{}} error={{ status: 404, statusText: "Not Found", data: null, internal: false }} />
    </MemoryRouter>);
    expect(html).toContain("404");
    expect(html).toContain(errorMessages[lang].notFound);
    expect(html).not.toContain("undefined");
  });
  it.each(["ja", "en"] as const)("renders the %s generic error text", (lang) => {
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[`/?lang=${lang}`]}>
      <ErrorBoundary params={{}} error={{ status: 500, statusText: "Internal Server Error", data: null, internal: false }} />
    </MemoryRouter>);
    expect(html).toContain(errorMessages[lang].error);
    expect(html).toContain(errorMessages[lang].unexpected);
  });
});
