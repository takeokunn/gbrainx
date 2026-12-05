import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true });
const base = "http://127.0.0.1:5199";
async function contextFor({ failImport = false } = {}) {
  const context = await browser.newContext();
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname.endsWith("typeform.com")) return route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" });
    if (failImport && url.pathname.includes("@typeform_embed-react.js")) return route.abort();
    if (url.hostname !== "127.0.0.1") return route.abort();
    return route.continue();
  });
  return context;
}

try {
  for (const [path, label, id, source] of [
    ["/", "Join early access", "buyer-test", "lp-buyer"],
    ["/sell", "Apply as an author", "seller-test", "lp-seller"],
  ]) {
    const context = await contextFor();
    const page = await context.newPage();
    const external = [];
    page.on("request", request => { if (new URL(request.url()).hostname.endsWith("typeform.com") || request.url().includes("@typeform_embed-react.js")) external.push(request.url()); });
    await page.goto(`${base}${path}?lang=en&utm_source=alpha&utm_medium=beta&utm_campaign=gamma`);
    await page.waitForLoadState("networkidle");
    assert.equal(external.length, 0, `${path}: no Typeform request before click`);
    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: label }).first().click();
    const reserved = await popupPromise;
    const frame = page.locator(".tf-v1-popup iframe");
    await frame.waitFor();
    const url = new URL(await frame.getAttribute("src"));
    assert.equal(url.pathname, `/to/${id}`);
    assert.deepEqual([...new URLSearchParams(url.hash.slice(1))], [["lang", "en"], ["source", source]]);
    for (const [key, value] of [["utm_source", "alpha"], ["utm_medium", "beta"], ["utm_campaign", "gamma"]]) assert.equal(url.searchParams.get(key), value);
    const closed = reserved.waitForEvent("close");
    await page.evaluate(embedId => window.postMessage({ type: "form-ready", embedId }, "*"), url.searchParams.get("typeform-embed-id"));
    await closed;
    await context.close();
    console.log(`${path}: lazy load, hidden fields, UTM and ready verified`);
  }

  {
    const context = await contextFor();
    const page = await context.newPage();
    await page.goto(`${base}/sell?lang=en&utm_medium=beta`);
    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Apply as an author" }).first().click();
    const popup = await popupPromise;
    await popup.waitForURL("https://form.typeform.com/**", { timeout: 15000 });
    const url = new URL(popup.url());
    assert.equal(url.pathname, "/to/seller-test");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("source"), "lp-seller");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("utm_medium"), "beta");
    await context.close();
    console.log("iframe never ready: reserved tab verified");
  }

  for (const blockPopup of [false, true]) {
    const context = await contextFor({ failImport: true });
    if (blockPopup) await context.addInitScript(() => { window.open = () => null; });
    const page = await context.newPage();
    await page.goto(`${base}/?lang=en&utm_source=alpha`);
    const popupPromise = blockPopup ? null : page.waitForEvent("popup");
    await page.getByRole("button", { name: "Join early access" }).first().click();
    let url;
    if (popupPromise) {
      const popup = await popupPromise;
      await popup.waitForURL("https://form.typeform.com/**");
      url = new URL(popup.url());
    } else {
      const link = page.getByRole("link", { name: "Join early access" });
      await link.waitFor();
      url = new URL(await link.getAttribute("href"));
      assert.equal(await link.getAttribute("target"), "_blank");
    }
    assert.equal(url.pathname, "/to/buyer-test");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("lang"), "en");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("source"), "lp-buyer");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("utm_source"), "alpha");
    await context.close();
    console.log(`import failure: ${blockPopup ? "fallback link" : "reserved tab"} verified`);
  }
} finally { await browser.close(); }
