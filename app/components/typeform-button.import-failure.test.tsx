// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { TypeformButton } from "./typeform-button";

// The embed chunk cannot be fetched (offline, blocked, bad deploy): the dynamic import rejects.
vi.mock("@typeform/embed-react", () => { throw new Error("chunk failed to load"); });

it("replaces the button with a link to the form when the library fails to load", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubEnv("NEXT_PUBLIC_TYPEFORM_WAITLIST_ID", "buyer-form");
  window.history.replaceState(null, "", "/?utm_source=alpha");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<TypeformButton audience="buyer" lang="en" className="cta">Join</TypeformButton>); });
  await act(async () => { container.querySelector("button")!.click(); });
  await vi.waitFor(() => expect(container.querySelector("a")).not.toBeNull());

  const link = container.querySelector("a")!;
  const url = new URL(link.href);
  expect(url.origin + url.pathname).toBe("https://form.typeform.com/to/buyer-form");
  expect(Object.fromEntries(new URLSearchParams(url.hash.slice(1)))).toEqual({ lang: "en", source: "lp-buyer", utm_source: "alpha" });
  expect(link.target).toBe("_blank");
  expect(link.rel.split(" ").sort()).toEqual(["noopener", "noreferrer"]);
  expect(container.querySelector("button")).toBeNull();
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
});
