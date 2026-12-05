import { expect, test } from "@playwright/test";
import { lpDict } from "./dict";

test("buyer Typeform CTA opens the popup or its fallback", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const label = lpDict("ja").ctaForm;
  const button = page.getByRole("button", { name: label, exact: true }).first();
  if (await button.count() === 0) {
    test.skip(true, "Buyer Typeform ID is not configured");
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
    if (await fallback.isVisible()) return "fallback";
    return "waiting";
  }, { timeout: 15000 }).not.toBe("waiting");

  if (await page.locator("html").getAttribute("data-typeform-ready") === "true") {
    const src = await frame.getAttribute("src");
    expect(src).toBeTruthy();
    const url = new URL(src!);
    expect(url.origin).toBe("https://form.typeform.com");
    expect(url.pathname).toMatch(/^\/to\/[^/]+$/);
  } else {
    const href = await fallback.getAttribute("href");
    expect(href).toBeTruthy();
    const url = new URL(href!);
    expect(url.origin).toBe("https://form.typeform.com");
    expect(url.pathname).toMatch(/^\/to\/[^/]+$/);
    expect(await fallback.getAttribute("target")).toBe("_blank");
    const popupPromise = page.waitForEvent("popup");
    await fallback.click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL(url.toString());
  }
});
