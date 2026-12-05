import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

// Usage: node e2e/typeform-browser-check.mjs <base-url> [--buyer-id <id>] [--seller-id <id>] [--buyer-only]
// The app must have both form IDs configured, or just the buyer ID with --buyer-only. Without --*-id the
// check takes each form id from the popup and requires the fallback link to carry the same one.
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
if (!args[0] || args[0].startsWith("--")) {
  console.error("usage: node e2e/typeform-browser-check.mjs <base-url> [--buyer-id <id>] [--seller-id <id>] [--buyer-only]");
  process.exit(2);
}
const base = new URL(args[0]).origin;
const expectedIds = { buyer: option("--buyer-id"), seller: option("--seller-id") };
const buyerOnly = args.includes("--buyer-only");
const seenIds = {};

// The Typeform embed is the dynamic import's chunk: `@typeform_embed-react.js` under the dev server
// (prebundled dependency) and `/assets/build-<hash>.js` in a production build.
const isEmbedScript = url => /@typeform_embed-react\.js$|\/assets\/build-[^/]+\.js$/.test(url.pathname);
// A static import bundles the library into an ordinary route chunk, so the file name proves nothing;
// the popup's CSS class is a string only the library contains.
const EMBED_MARKER = "tf-v1-popup";
const isTypeformRequest = url => url.hostname.endsWith("typeform.com") || isEmbedScript(url);

async function contextFor({ failImport = false } = {}) {
  const context = await browser.newContext();
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname.endsWith("typeform.com")) return route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" });
    if (failImport && isEmbedScript(url)) return route.abort();
    if (url.origin !== base) return route.abort();
    return route.continue();
  });
  return context;
}

function checkId(audience, id) {
  assert.ok(id, `${audience}: form id is empty`);
  if (expectedIds[audience]) assert.equal(id, expectedIds[audience], `${audience}: form id`);
  if (seenIds[audience]) assert.equal(id, seenIds[audience], `${audience}: form id differs between popup and fallback`);
  seenIds[audience] = id;
}

const browser = await chromium.launch({ headless: true });

try {
  for (const [path, label, audience, source] of [
    ["/", "Join early access", "buyer", "lp-buyer"],
    ["/sell", "Apply as an author", "seller", "lp-seller"],
  ].filter(([, , audience]) => !buyerOnly || audience === "buyer")) {
    const context = await contextFor();
    const page = await context.newPage();
    const external = [];
    page.on("request", request => { if (isTypeformRequest(new URL(request.url()))) external.push(request.url()); });
    const scans = [];
    page.on("response", response => {
      if (response.request().resourceType() !== "script") return;
      scans.push(response.text().then(text => { if (text.includes(EMBED_MARKER)) external.push(`${response.url()} contains the Typeform embed`); }, () => {}));
    });
    await page.goto(`${base}${path}?lang=en&utm_source=alpha&utm_medium=beta&utm_campaign=gamma`);
    await page.waitForLoadState("networkidle");
    await Promise.all(scans);
    assert.equal(external.length, 0, `${path}: no Typeform request before click`);
    await page.getByRole("button", { name: label }).first().click();
    const frame = page.locator(".tf-v1-popup iframe");
    await frame.waitFor();
    const url = new URL(await frame.getAttribute("src"));
    const id = url.pathname.match(/^\/to\/([^/]+)$/)?.[1];
    checkId(audience, id);
    assert.deepEqual([...new URLSearchParams(url.hash.slice(1))], [["lang", "en"], ["source", source]]);
    for (const [key, value] of [["utm_source", "alpha"], ["utm_medium", "beta"], ["utm_campaign", "gamma"]]) assert.equal(url.searchParams.get(key), value);
    await page.evaluate(embedId => window.postMessage({ type: "form-ready", embedId }, "*"), url.searchParams.get("typeform-embed-id"));
    // The 10 s open timer must stay cleared once the form is ready: no fallback link, popup still open.
    await page.waitForTimeout(11000);
    assert.equal(await page.getByRole("link", { name: label }).count(), 0, `${path}: fallback link appeared after the form was ready`);
    assert.equal(await frame.count(), 1, `${path}: popup closed after the form was ready`);
    assert.equal(context.pages().length, 1, `${path}: no extra tab on success`);
    await context.close();
    console.log(`${path}: lazy load, hidden fields, UTM and ready verified, no fallback after ready`);
  }

  {
    const context = await contextFor();
    const page = await context.newPage();
    const [path, label, audience, source] = buyerOnly ? ["/", "Join early access", "buyer", "lp-buyer"] : ["/sell", "Apply as an author", "seller", "lp-seller"];
    await page.goto(`${base}${path}?lang=en&utm_medium=beta`);
    await page.getByRole("button", { name: label }).first().click();
    const link = page.getByRole("link", { name: label });
    await link.waitFor({ timeout: 15000 });
    const url = new URL(await link.getAttribute("href"));
    assert.equal(url.pathname, `/to/${seenIds[audience]}`);
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("source"), source);
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("utm_medium"), "beta");
    await context.close();
    console.log("iframe never ready: fallback link verified");
  }

  {
    const context = await contextFor({ failImport: true });
    const page = await context.newPage();
    await page.goto(`${base}/?lang=en&utm_source=alpha`);
    await page.getByRole("button", { name: "Join early access" }).first().click();
    const link = page.getByRole("link", { name: "Join early access" });
    await link.waitFor();
    const url = new URL(await link.getAttribute("href"));
    assert.equal(await link.getAttribute("target"), "_blank");
    assert.equal(url.pathname, `/to/${seenIds.buyer}`);
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("lang"), "en");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("source"), "lp-buyer");
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("utm_source"), "alpha");
    const popupPromise = page.waitForEvent("popup");
    await link.click();
    const popup = await popupPromise;
    await popup.waitForURL("https://form.typeform.com/**");
    assert.equal(new URL(popup.url()).pathname, `/to/${seenIds.buyer}`);
    await context.close();
    console.log("import failure: fallback link opens a new tab");
  }

  for (const [path, audience, jaLabel, enLabel, source] of [
    ["/", "buyer", "早期アクセスに登録", "Join early access", "lp-buyer"],
    ["/sell", "seller", "出品者として申し込む", "Apply as an author", "lp-seller"],
  ].filter(([, audience]) => !buyerOnly || audience === "buyer")) {
    const context = await contextFor({ failImport: true });
    const page = await context.newPage();
    await page.goto(`${base}${path}?lang=ja&utm_source=alpha&utm_medium=beta&utm_campaign=gamma`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: jaLabel }).first().click();
    await page.getByRole("link", { name: jaLabel }).waitFor();
    for (const [lang, label, control] of [["en", enLabel, "EN"], ["ja", jaLabel, "JA"]]) {
      await page.getByRole("button", { name: control, exact: true }).click();
      const link = page.getByRole("link", { name: label });
      await link.waitFor();
      const url = new URL(await link.getAttribute("href"));
      const hidden = new URLSearchParams(url.hash.slice(1));
      assert.equal(url.pathname, `/to/${seenIds[audience]}`);
      assert.equal(hidden.get("lang"), lang);
      assert.equal(hidden.get("source"), source);
      for (const [key, value] of [["utm_source", "alpha"], ["utm_medium", "beta"], ["utm_campaign", "gamma"]]) assert.equal(hidden.get(key), value);
    }
    await context.close();
    console.log(`${path}: fallback follows language changes and retains source and UTM`);
  }
} finally { await browser.close(); }
