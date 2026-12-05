import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { lpDict } from "./dict";

const seller = JSON.parse(readFileSync(new URL("../app/sell/i18n.json", import.meta.url), "utf8")) as typeof import("../app/sell/i18n.json");
const utm = { utm_source: "e2e-source", utm_medium: "e2e-medium", utm_campaign: "e2e-campaign" };
const mock = process.env.TYPEFORM_TEST_MOCK;

for (const audience of ["buyer", "seller"] as const) {
  for (const lang of ["ja", "en"] as const) {
    test(`${audience} ${lang} Typeform ${audience === "buyer" ? "popup" : "popup or fallback"} carries language and attribution`, async ({ page, context, baseURL }) => {
      if (mock) {
        const hostname = new URL(baseURL!).hostname;
        if (hostname !== "127.0.0.1" && hostname !== "localhost") throw new Error("Typeform mocks require a local base URL");
        if (mock === "fallback") await context.route("**/@typeform_embed-react.js*", route => route.abort());
        await context.route("https://form.typeform.com/**", route => route.fulfill({
          status: 200, contentType: "text/html",
          body: mock === "ready" ? `<script>parent.postMessage({type:'form-ready',embedId:new URL(location.href).searchParams.get('typeform-embed-id')}, '*')</script>` : "<!doctype html>",
        }));
      }
      const query = new URLSearchParams({ lang, ...utm });
      await page.goto(`${audience === "buyer" ? "/" : "/sell"}?${query}`);
      await page.waitForLoadState("networkidle");
      const label = audience === "buyer" ? lpDict(lang).ctaForm : seller[lang].ctaForm;
      const button = page.getByRole("button", { name: label, exact: true }).first();
      if (await button.count() === 0) {
        test.skip(true, `${audience} Typeform CTA is not configured`);
        return;
      }

      await page.evaluate(() => {
        window.addEventListener("message", event => {
          const frame = document.querySelector<HTMLIFrameElement>(".tf-v1-popup iframe");
          if (event.origin === "https://form.typeform.com" && frame && event.source === frame.contentWindow &&
              event.data?.type === "form-ready" && event.data.embedId === new URL(frame.src).searchParams.get("typeform-embed-id")) {
            document.documentElement.dataset.typeformReady = "true";
          }
        });
      });
      await button.click();
      const frame = page.locator(".tf-v1-popup iframe");
      const fallback = page.getByRole("link", { name: label, exact: true }).first();
      await expect.poll(async () => {
        if (await frame.isVisible() && await page.locator("html").getAttribute("data-typeform-ready") === "true") return "popup";
        if (audience === "seller" && await fallback.isVisible()) return "fallback";
        return "waiting";
      }, { timeout: 15000 }).not.toBe("waiting");

      const ready = await page.locator("html").getAttribute("data-typeform-ready") === "true";
      if (mock) expect(ready).toBe(mock === "ready");
      const raw = ready ? await frame.getAttribute("src") : await fallback.getAttribute("href");
      expect(raw).toBeTruthy();
      const url = new URL(raw!);
      expect(url.origin).toBe("https://form.typeform.com");
      expect(url.pathname).toMatch(/^\/to\/[^/]+$/);
      if (audience === "buyer") expect(url.pathname).toBe("/to/YXYD9Z1a");
      const hidden = new URLSearchParams(url.hash.slice(1));
      expect(hidden.get("lang")).toBe(lang);
      expect(hidden.get("source")).toBe(`lp-${audience}`);
      for (const [key, value] of Object.entries(utm)) expect((ready ? url.searchParams : hidden).get(key)).toBe(value);
      if (!ready) {
        await expect(fallback).toHaveAttribute("target", "_blank");
        const popupPromise = page.waitForEvent("popup");
        await fallback.click();
        const popup = await popupPromise;
        await expect(popup).toHaveURL(url.toString());
      }
    });
  }
}
