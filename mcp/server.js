import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { scrub } from "./scrub.mjs";

const DEFAULT_API_URL = "https://c0mpiled15-dev.bararararatty.workers.dev";
const tools = [
  {
    name: "search",
    description: "Search for up to three matching packs. If none match, continue without a pack.",
    inputSchema: { type: "object", properties: { errorSignature: { type: "string" }, repoContext: { type: "object", description: "Language, target and dependencies of the repository." } }, required: ["errorSignature", "repoContext"] },
  },
  {
    name: "simulate",
    description: "Predict whether a pack resolves an error. Buy only when simulate returns shouldBuy: true.",
    inputSchema: { type: "object", properties: { packId: { type: "string" }, errorSignature: { type: "string" } }, required: ["packId", "errorSignature"] },
  },
  {
    name: "buy",
    description: "Buy a pack for this session. Buy only when simulate returns shouldBuy: true.",
    inputSchema: { type: "object", properties: { packId: { type: "string" }, sessionId: { type: "string", description: "Optional; must match the configured session ID." } }, required: ["packId"] },
  },
  {
    name: "mount",
    description: "Mount a purchased pack as reference information.",
    inputSchema: { type: "object", properties: { packId: { type: "string" } }, required: ["packId"] },
  },
];

const result = (value, isError = false) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], ...(isError ? { isError: true } : {}) });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
const errorText = (value) => typeof value === "string" ? value : JSON.stringify(value);
const cleanText = (text) => {
  const result = scrub(text);
  return result.rescan ? "[REDACTED]" : result.text;
};

function cleanContext(value, sensitive = false) {
  if (value === null) return null;
  if (typeof value !== "object") return sensitive ? "[REDACTED]" : typeof value === "string" ? cleanText(value) : value;
  if (Array.isArray(value)) return value.map((item) => cleanContext(item, sensitive));
  const entries = Object.entries(value).map(([key, item]) => {
    const name = key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2");
    const credential = scrub(`${name}=x`).report.some(({ kind }) => kind === "ENV") || scrub(`${name}: x`).report.some(({ kind }) => kind === "AUTHORIZATION");
    return [sensitive ? "[REDACTED]" : cleanText(key), cleanContext(item, sensitive || credential)];
  });
  if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error("repoContext keys collide after scrubbing");
  return Object.fromEntries(entries);
}

export function createServer({ fetch: fetchImpl = globalThis.fetch, apiUrl = process.env.GBRAINX_API_URL || DEFAULT_API_URL, sessionId = process.env.GBRAINX_SESSION_ID } = {}) {
  if (!sessionId) {
    sessionId = randomUUID();
    process.stderr.write(`Generated session ID: ${sessionId}\n`);
  }
  const predictions = new Map();
  const base = `${apiUrl.replace(/\/+$/, "")}/api`;

  async function call(name, args) {
    if (!tools.some((tool) => tool.name === name)) return result(`Unknown tool: ${name}`, true);
    if (!args || typeof args !== "object" || Array.isArray(args)) return result("Arguments must be an object", true);
    if ((name === "search" || name === "simulate") && typeof args.errorSignature !== "string") return result("errorSignature must be a string", true);
    if (name === "search" && (!args.repoContext || typeof args.repoContext !== "object" || Array.isArray(args.repoContext))) return result("repoContext must be an object", true);
    if (name !== "search" && (typeof args.packId !== "string" || !/^[\w-]+$/.test(args.packId))) return result("packId must contain only letters, digits, underscores, or hyphens", true);
    if (name === "buy" && args.sessionId !== undefined && args.sessionId !== sessionId) return result("sessionId must match the configured session", true);
    if (name === "buy" && predictions.get(args.packId) === false) return result("Purchase refused: simulate returned shouldBuy: false for this pack", true);

    try {
      if (name === "search" || name === "simulate") {
        const contextBytes = name === "search" ? Buffer.byteLength(JSON.stringify(args.repoContext), "utf8") : 0;
        if (Buffer.byteLength(args.errorSignature, "utf8") + contextBytes > 8192) return result("Input exceeds 8192 bytes", true);
      }
      let url;
      let options = { signal: AbortSignal.timeout(15000) };
      if (name === "search") {
        const query = new URLSearchParams({ errorSignature: cleanText(args.errorSignature), sessionId });
        query.set("repoContext", JSON.stringify(cleanContext(args.repoContext)));
        url = `${base}/packs/search?${query}`;
      } else {
        url = `${base}/packs/${encodeURIComponent(args.packId)}/${name}`;
        if (name === "mount") url += `?${new URLSearchParams({ sessionId })}`;
        else options = { ...options, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(name === "simulate" ? { errorSignature: cleanText(args.errorSignature), sessionId } : { sessionId }) };
      }
      const response = await fetchImpl(url, options);
      let data;
      try {
        data = await response.json();
      } catch {
        if (name === "mount" && response.status === 402) return result("Purchase required before mounting", true);
        return result(`Exchange API returned invalid JSON (${response.status})`, true);
      }
      if (!response.ok) {
        if (name === "mount" && response.status === 402) return result(`Purchase required before mounting: ${errorText(data.error ?? "not purchased")}`, true);
        return result(`Exchange API error (${response.status}): ${errorText(data.error ?? data)}`, true);
      }
      if (name === "simulate") predictions.set(args.packId, data.shouldBuy === true);
      return result(data);
    } catch (error) {
      const code = error?.cause?.code;
      return result(`Exchange API request failed: ${error instanceof Error ? error.message : String(error)}${code ? ` (${code})` : ""}`, true);
    }
  }

  return {
    async handle(message) {
      if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") return rpcError(message?.id ?? null, -32600, "Invalid Request");
      if (!("id" in message)) return undefined;
      const { id, method, params } = message;
      let value;
      if (method === "initialize") value = { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "gbrainx-mcp", version: "0.1.0" } };
      else if (method === "ping") value = {};
      else if (method === "tools/list") value = { tools };
      else if (method === "tools/call") value = await call(params?.name, params?.arguments ?? {});
      else return rpcError(id, -32601, "Method not found");
      return { jsonrpc: "2.0", id, result: value };
    },
  };
}
