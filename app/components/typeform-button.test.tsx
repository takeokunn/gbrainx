// @vitest-environment jsdom
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypeformButton } from "./typeform-button";

type PopupProps = {
  id: string; hidden: Record<string, string>; transitiveSearchParams: string[];
  embedRef: { current?: { open: () => void } }; onReady: () => void; onClose: () => void;
};

// Stands in for @typeform/embed-react. `embed` decides how the popup behaves once it is mounted.
const popup = vi.hoisted(() => ({
  loads: 0,
  embed: "ok" as "ok" | "missing" | "throws",
  props: undefined as unknown,
  opened: 0,
}));

function FakePopupButton(props: PopupProps) {
  popup.props = props;
  if (popup.embed !== "missing") {
    props.embedRef.current = { open: () => { popup.opened += 1; if (popup.embed === "throws") throw new Error("open failed"); } };
  }
  return null;
}

vi.mock("@typeform/embed-react", () => {
  popup.loads += 1;
  return { PopupButton: FakePopupButton as ComponentType<PopupProps> };
});

// Counts the factory call made by a static import of the component, which runs before any test body.
const loadsDuringImport = popup.loads;

let container: HTMLDivElement;
let root: Root;

async function flush() {
  await act(async () => { await Promise.resolve(); });
}

async function mount(audience: "buyer" | "seller" = "buyer", lang: "ja" | "en" = "en") {
  await act(async () => {
    root.render(<TypeformButton audience={audience} lang={lang} className="cta">Join</TypeformButton>);
  });
}

async function click() {
  await act(async () => { container.querySelector("button")!.click(); });
  await flush();
}

const hash = (href: string) => new URLSearchParams(new URL(href).hash.slice(1));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubEnv("NEXT_PUBLIC_TYPEFORM_WAITLIST_ID", "buyer-form");
  vi.stubEnv("NEXT_PUBLIC_TYPEFORM_AUTHOR_ID", "seller-form");
  vi.resetModules();
  popup.embed = "ok"; popup.props = undefined; popup.opened = 0; popup.loads = 0;
  window.history.replaceState(null, "", "/?utm_source=alpha&utm_medium=beta&utm_campaign=gamma&other=x");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("TypeformButton without a form id", () => {
  it.each([["buyer", "NEXT_PUBLIC_TYPEFORM_WAITLIST_ID"], ["seller", "NEXT_PUBLIC_TYPEFORM_AUTHOR_ID"]] as const)(
    "renders nothing for the %s audience when %s is unset", async (audience, variable) => {
      vi.stubEnv(variable, "");
      await mount(audience);
      expect(container.innerHTML).toBe("");
    },
  );
});

describe("TypeformButton loading", () => {
  it("does not import the Typeform library statically", () => {
    expect(loadsDuringImport).toBe(0);
  });

  it("does not import the Typeform library until the button is clicked", async () => {
    await mount();
    await flush();
    expect(popup.loads).toBe(0);
    expect(container.querySelector("button")?.textContent).toBe("Join");
    await click();
    expect(popup.loads).toBe(1);
  });
});

describe("TypeformButton popup", () => {
  it.each([
    ["buyer", "buyer-form", "lp-buyer"],
    ["seller", "seller-form", "lp-seller"],
  ] as const)("opens the %s form with its hidden fields and UTM pass-through", async (audience, id, source) => {
    await mount(audience, "ja");
    await click();
    const props = popup.props as PopupProps;
    expect(props.id).toBe(id);
    expect(props.hidden).toEqual({ lang: "ja", source });
    expect(props.transitiveSearchParams).toEqual(["utm_source", "utm_medium", "utm_campaign"]);
    expect(popup.opened).toBe(1);
    expect(container.querySelector("a")).toBeNull();
  });

  it("ignores a second click while the popup is mounted", async () => {
    await mount();
    await click();
    await click();
    expect(popup.opened).toBe(1);
  });

  it("keeps the popup and shows no link after the form is ready", async () => {
    vi.useFakeTimers();
    await mount();
    await click();
    await act(async () => { (popup.props as PopupProps).onReady(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(11000); });
    expect(container.querySelector("a")).toBeNull();
    expect(popup.props).toBeDefined();
  });

  it("brings the button back when the popup is closed", async () => {
    await mount();
    await click();
    await act(async () => { (popup.props as PopupProps).onClose(); });
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("button")).not.toBeNull();
  });
});

describe("TypeformButton fallback link", () => {
  function expectFallback(audience: "buyer" | "seller", lang: "ja" | "en") {
    const link = container.querySelector("a")!;
    expect(link).not.toBeNull();
    expect(container.querySelector("button")).toBeNull();
    const url = new URL(link.href);
    expect(url.origin + url.pathname).toBe(`https://form.typeform.com/to/${audience}-form`);
    expect(Object.fromEntries(hash(link.href))).toEqual({
      lang, source: `lp-${audience}`, utm_source: "alpha", utm_medium: "beta", utm_campaign: "gamma",
    });
    expect(link.target).toBe("_blank");
    expect(link.rel.split(" ").sort()).toEqual(["noopener", "noreferrer"]);
    expect(link.textContent).toBe("Join");
    expect(link.className).toBe("cta");
  }

  it("replaces the button when the popup is unavailable", async () => {
    popup.embed = "missing";
    await mount("seller", "ja");
    await click();
    expectFallback("seller", "ja");
  });

  it("replaces the button when opening the popup throws", async () => {
    popup.embed = "throws";
    await mount("buyer", "ja");
    await click();
    expectFallback("buyer", "ja");
  });

  it("appears when the form is not ready within 10 seconds", async () => {
    vi.useFakeTimers();
    await mount("seller", "en");
    await click();
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(container.querySelector("a")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expectFallback("seller", "en");
  });

  it("follows the page language after the link is shown", async () => {
    popup.embed = "missing";
    await mount("buyer", "en");
    await click();
    expect(hash(container.querySelector("a")!.href).get("lang")).toBe("en");
    await mount("buyer", "ja");
    expect(hash(container.querySelector("a")!.href).get("lang")).toBe("ja");
  });

  it("omits UTM keys the page URL does not carry", async () => {
    window.history.replaceState(null, "", "/?utm_medium=beta");
    popup.embed = "missing";
    await mount();
    await click();
    expect(Object.fromEntries(hash(container.querySelector("a")!.href))).toEqual({
      lang: "en", source: "lp-buyer", utm_medium: "beta",
    });
  });
});
