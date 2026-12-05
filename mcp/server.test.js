import { describe, expect, it, vi } from "vitest";
import { createServer } from "./server.js";

const request = (id, method, params) => ({ jsonrpc: "2.0", id, method, params });
const call = (server, id, name, args) => server.handle(request(id, "tools/call", { name, arguments: args }));
const content = (response) => JSON.parse(response.result.content[0].text);

describe("MCP JSON-RPC", () => {
  it("scrubs the search error signature before the API request", async () => {
    const fetch = vi.fn(async () => Response.json({ candidates: [] }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const values = ["AKIA" + "IOSFODNN7EXAMPLE", "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8", "build-01" + ".corp"];
    await call(server, 1, "search", { errorSignature: `error ${values.join(" ")}`, repoContext: {} });
    expect(fetch).toHaveBeenCalledTimes(1);
    const signature = new URL(fetch.mock.calls[0][0]).searchParams.get("errorSignature");
    expect(signature).toBe("error [REDACTED_AWS_KEY] [REDACTED_GH_TOKEN] [REDACTED_HOST]");
    for (const value of values) expect(signature).not.toContain(value);
    const random = "x9Kf2Lq8" + "Zr4Tn7Vb" + "3Wc6Yd1H" + "g5Js0Pa";
    await call(server, 2, "search", { errorSignature: random + "KEY=" + values[0], repoContext: {} });
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get("errorSignature")).toBe("[REDACTED]");
  });

  it("scrubs nested search context keys and values while preserving structure", async () => {
    const fetch = vi.fn(async () => Response.json({ candidates: [] }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const aws = "AKIA" + "IOSFODNN7EXAMPLE";
    const host = "build-01" + ".corp";
    await call(server, 1, "search", { errorSignature: "error", repoContext: { [aws]: [{ host }, 42, null] } });
    const context = JSON.parse(new URL(fetch.mock.calls[0][0]).searchParams.get("repoContext"));
    expect(context).toEqual({ "[REDACTED_AWS_KEY]": [{ host: "[REDACTED_HOST]" }, 42, null] });
    expect(JSON.stringify(context)).not.toContain(aws);
    expect(JSON.stringify(context)).not.toContain(host);
    const result = await call(server, 2, "search", { errorSignature: "error", repoContext: { [aws]: 1, "[REDACTED_AWS_KEY]": 2 } });
    expect(result.result.isError).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("scrubs short credential values using their context keys", async () => {
    const fetch = vi.fn(async () => Response.json({ candidates: [] }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const value = "short" + " value";
    await call(server, 1, "search", { errorSignature: "error", repoContext: { nested: { PASSWORD: value, API_KEY: "abc", TOKEN: 12345 }, language: "js" } });
    const context = JSON.parse(new URL(fetch.mock.calls[0][0]).searchParams.get("repoContext"));
    expect(context).toEqual({ nested: { PASSWORD: "[REDACTED]", API_KEY: "[REDACTED]", TOKEN: "[REDACTED]" }, language: "js" });
    expect(JSON.stringify(context)).not.toContain(value);
  });

  it("scrubs authorization and every value under credential keys", async () => {
    const fetch = vi.fn(async () => Response.json({ candidates: [] }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const value = "s" + "hort";
    await call(server, 1, "search", { errorSignature: "error", repoContext: { authorization: value, apiKey: value, accessToken: value, clientSecret: value, APIKey: value, PASSWORD: [value, { nested: value }, null], language: "js" } });
    const context = JSON.parse(new URL(fetch.mock.calls[0][0]).searchParams.get("repoContext"));
    expect(context).toEqual({ authorization: "[REDACTED]", apiKey: "[REDACTED]", accessToken: "[REDACTED]", clientSecret: "[REDACTED]", APIKey: "[REDACTED]", PASSWORD: ["[REDACTED]", { "[REDACTED]": "[REDACTED]" }, null], language: "js" });
    expect(JSON.stringify(context)).not.toContain(value);
  });

  it("scrubs the simulation error signature before the API request", async () => {
    const fetch = vi.fn(async () => Response.json({ prediction: 0.8, shouldBuy: true }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const token = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
    await call(server, 1, "simulate", { packId: "pack-1", errorSignature: `error ${token}` });
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toEqual({ errorSignature: "error [REDACTED_GH_TOKEN]", sessionId: "session-1" });
    expect(body.errorSignature).not.toContain(token);
  });

  it("enforces the combined UTF-8 budget for search and the signature budget for simulate", async () => {
    const fetch = vi.fn(async () => Response.json({ candidates: [], shouldBuy: false }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const context = { k: "é".repeat(4091) };
    expect(Buffer.byteLength(JSON.stringify(context)) + Buffer.byteLength("ok")).toBe(8192);
    expect((await call(server, 1, "search", { errorSignature: "ok", repoContext: context })).result.isError).toBeUndefined();
    expect((await call(server, 2, "search", { errorSignature: "ok", repoContext: { k: context.k + "a" } })).result.isError).toBe(true);
    expect((await call(server, 3, "simulate", { packId: "p", errorSignature: "x".repeat(8192) })).result.isError).toBeUndefined();
    expect((await call(server, 4, "simulate", { packId: "p", errorSignature: "x".repeat(8193) })).result.isError).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("initializes, lists exactly four tools, handles ping and ignores notifications", async () => {
    const server = createServer({ fetch: vi.fn(), apiUrl: "https://example.test", sessionId: "session-1" });
    const initialized = await server.handle(request(1, "initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } }));
    expect(initialized.jsonrpc).toBe("2.0");
    expect(initialized.id).toBe(1);
    expect(initialized.result.serverInfo.name).toBe("gbrainx-mcp");
    expect(initialized.result.capabilities.tools).toBeDefined();
    const listed = await server.handle(request(2, "tools/list"));
    expect(listed.result.tools.map((tool) => tool.name).sort()).toEqual(["buy", "mount", "search", "simulate"]);
    expect(listed.result.tools.find((tool) => tool.name === "buy").description).toMatch(/shouldBuy/);
    expect((await server.handle(request(3, "ping"))).result).toEqual({});
    expect(await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeUndefined();
  });

  it("returns a supported protocol version when the requested version is unknown", async () => {
    const server = createServer({ fetch: vi.fn(), apiUrl: "https://example.test", sessionId: "session-1" });
    const response = await server.handle(request(1, "initialize", { protocolVersion: "2099-01-01", capabilities: {}, clientInfo: { name: "test", version: "1" } }));
    expect(["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"]).toContain(response.result.protocolVersion);
  });

  it("forwards each tool to the API and preserves responses and session", async () => {
    const fetch = vi.fn(async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/search")) return Response.json({ candidates: [{ id: "pack-1", title: "Pack", lift: 1, price: 0.5 }] });
      if (path.endsWith("/simulate")) return Response.json({ prediction: 0.9, reason: "match", shouldBuy: true });
      if (path.endsWith("/buy")) return Response.json({ transactionId: "tx-1", balanceUsd: 9.5, alreadyPurchased: false });
      if (path.endsWith("/mount")) return Response.json({ markdown: "# Pack", tokens: 2 });
      throw new Error(`Unexpected ${options.method} ${path}`);
    });
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    expect(content(await call(server, 1, "search", { errorSignature: "error x", repoContext: { language: "js" } }))).toEqual({ candidates: [{ id: "pack-1", title: "Pack", lift: 1, price: 0.5 }] });
    expect(content(await call(server, 2, "simulate", { packId: "pack-1", errorSignature: "error x" }))).toEqual({ prediction: 0.9, reason: "match", shouldBuy: true });
    expect(content(await call(server, 3, "buy", { packId: "pack-1" }))).toEqual({ transactionId: "tx-1", balanceUsd: 9.5, alreadyPurchased: false });
    expect(content(await call(server, 4, "mount", { packId: "pack-1" }))).toEqual({ markdown: "# Pack", tokens: 2 });
    expect(fetch).toHaveBeenCalledTimes(4);
    const [search, simulate, buy, mount] = fetch.mock.calls;
    expect(new URL(search[0]).pathname).toBe("/api/packs/search");
    expect(new URL(search[0]).searchParams.get("errorSignature")).toBe("error x");
    expect(new URL(search[0]).searchParams.get("sessionId")).toBe("session-1");
    expect(new URL(simulate[0]).pathname).toBe("/api/packs/pack-1/simulate");
    expect(simulate[1].method).toBe("POST");
    expect(JSON.parse(simulate[1].body)).toMatchObject({ errorSignature: "error x", sessionId: "session-1" });
    expect(new URL(buy[0]).pathname).toBe("/api/packs/pack-1/buy");
    expect(buy[1].method).toBe("POST");
    expect(JSON.parse(buy[1].body)).toMatchObject({ sessionId: "session-1" });
    expect(new URL(mount[0]).pathname).toBe("/api/packs/pack-1/mount");
    expect(new URL(mount[0]).searchParams.get("sessionId")).toBe("session-1");
  });

  it("refuses a purchase after a negative simulation without calling buy", async () => {
    const fetch = vi.fn(async () => Response.json({ prediction: 0.7, reason: "below threshold", shouldBuy: false }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    await call(server, 1, "simulate", { packId: "pack-1", errorSignature: "error" });
    const result = await call(server, 2, "buy", { packId: "pack-1" });
    expect(result.result.isError).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("allows a pack after a later positive simulation", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ prediction: 0.7, reason: "below threshold", shouldBuy: false }))
      .mockResolvedValueOnce(Response.json({ prediction: 0.9, reason: "match", shouldBuy: true }))
      .mockResolvedValueOnce(Response.json({ transactionId: "tx" }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    await call(server, 1, "simulate", { packId: "pack-1", errorSignature: "first" });
    await call(server, 2, "simulate", { packId: "pack-1", errorSignature: "second" });
    const result = await call(server, 3, "buy", { packId: "pack-1" });
    expect(result.result.isError).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("returns a purchase-required tool error for mount HTTP 402", async () => {
    const server = createServer({ fetch: vi.fn(async () => Response.json({ error: "not_purchased" }, { status: 402 })), apiUrl: "https://example.test", sessionId: "session-1" });
    const response = await call(server, 1, "mount", { packId: "pack-1" });
    expect(response.result.isError).toBe(true);
    expect(response.result.content[0].text).toMatch(/purchas|buy|購入/i);
  });

  it("returns a readable network error and stays usable", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("connection failed")).mockResolvedValueOnce(Response.json({ candidates: [] }));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const failed = await call(server, 1, "search", { errorSignature: "x", repoContext: {} });
    expect(failed.result.isError).toBe(true);
    expect(failed.result.content[0].text).toContain("connection failed");
    expect(content(await call(server, 2, "search", { errorSignature: "x", repoContext: {} }))).toEqual({ candidates: [] });
  });

  it("rejects invalid inputs without calling the API", async () => {
    const fetch = vi.fn();
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    for (const [name, args] of [["unknown", {}], ["search", null], ["search", { errorSignature: 1, repoContext: {} }], ["search", { errorSignature: "x", repoContext: [] }], ["simulate", { packId: "x", errorSignature: 1 }], ["buy", { packId: "../x" }], ["buy", { packId: "x", sessionId: "other" }], ["mount", { packId: "\ud800" }]]) {
      expect((await call(server, 1, name, args)).result.isError).toBe(true);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect((await server.handle(request(2, "missing"))).error.code).toBe(-32601);
    expect((await server.handle({ id: 3 })).error.code).toBe(-32600);
  });

  it("returns HTTP, structured API and network errors and supplies a timeout signal", async () => {
    const timeoutSignal = vi.spyOn(AbortSignal, "timeout");
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { reason: "funds" } }, { status: 402 }))
      .mockRejectedValueOnce(new Error("fetch failed", { cause: { code: "ECONNREFUSED" } }))
      .mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    const server = createServer({ fetch, apiUrl: "https://example.test", sessionId: "session-1" });
    const buy = await call(server, 1, "buy", { packId: "p" });
    expect(buy.result.isError).toBe(true);
    expect(buy.result.content[0].text).toContain('{"reason":"funds"}');
    const network = await call(server, 2, "buy", { packId: "p" });
    expect(network.result.content[0].text).toContain("ECONNREFUSED");
    const timeout = await call(server, 3, "buy", { packId: "p" });
    expect(timeout.result.isError).toBe(true);
    expect(fetch.mock.calls.every(([, options]) => options.signal instanceof AbortSignal)).toBe(true);
    expect(timeoutSignal).toHaveBeenCalledWith(15000);
    timeoutSignal.mockRestore();
  });

  it("uses the default API and generated session when environment variables are absent", async () => {
    const oldApi = process.env.GBRAINX_API_URL;
    const oldSession = process.env.GBRAINX_SESSION_ID;
    delete process.env.GBRAINX_API_URL;
    delete process.env.GBRAINX_SESSION_ID;
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const fetch = vi.fn(async () => Response.json({ candidates: [] }));
      const server = createServer({ fetch });
      await call(server, 1, "search", { errorSignature: "x", repoContext: {} });
      const url = new URL(fetch.mock.calls[0][0]);
      expect(url.origin).toBe("https://c0mpiled15-dev.bararararatty.workers.dev");
      expect(url.pathname).toBe("/api/packs/search");
      expect(url.searchParams.get("sessionId")).toMatch(/^[\da-f-]{36}$/);
      expect(stderr).toHaveBeenCalledWith(expect.stringContaining(url.searchParams.get("sessionId")));
    } finally {
      stderr.mockRestore();
      if (oldApi === undefined) delete process.env.GBRAINX_API_URL; else process.env.GBRAINX_API_URL = oldApi;
      if (oldSession === undefined) delete process.env.GBRAINX_SESSION_ID; else process.env.GBRAINX_SESSION_ID = oldSession;
    }
  });
});
