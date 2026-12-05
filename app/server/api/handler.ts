import { SESSION, FACTORY_TIMELINE_MS, PACK } from "../../demo/model";
import { Ledger } from "../ledger";
import { demoMemoryPages } from "../demo-data";
import { AUTO_BUY_MIN_PREDICTION, CREATOR_SHARE, PRICE_USD, type GBrainPack, type MemoryPage, type SessionEvent } from "../types";
import { MAX_EVENT_BYTES, MAX_SESSION_EVENTS, readSessionEvent, validSessionId } from "./session-event";
import { createGates, GateError } from "./gates";
import { scrub } from "../scrub";

type GateSource = "live" | "mock" | undefined;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_SESSIONS = 200;
const MAX_JOBS = 100;
interface Job { id: string; result: Promise<GBrainPack>; progress: Promise<GateSource>[] }
export interface Store {
  pages: Map<string, MemoryPage>;
  packs: Map<string, GBrainPack>;
  jobs: Map<string, Job>;
  sessions: Map<string, SessionEvent[]>;
  reset(): void;
}
function demoPack(): GBrainPack {
  return {
    id: "nixos-native-clib-linking", version: "1.0", title: PACK.title,
    errorSignatures: [SESSION.searchQuery], markdown: `# ${PACK.title}\n\n${PACK.nodes.map((node) => `- [[${node}]]`).join("\n")}\n\n${SESSION.diff.map(({ file, line }) => `${file}: ${line}`).join("\n")}`,
    nodes: [...PACK.nodes], citations: PACK.nodes.map((id) => ({ id, source: id })),
    scrub: [{ kind: "AWS_KEY", count: 1 }, { kind: "HOST", count: 1 }, { kind: "GH_TOKEN", count: 1 }],
    eval: { tasks: PACK.nodes.map((name) => ({ name, without: false, with: true, seconds: 0 })), passedWithout: 0, passedWith: 3, lift: 1 },
    priceUsd: PRICE_USD, creatorShare: CREATOR_SHARE, status: "listed", createdAt: new Date().toISOString(),
  };
}
export class MemoryStore implements Store {
  pages = new Map<string, MemoryPage>();
  packs = new Map<string, GBrainPack>();
  jobs = new Map<string, Job>();
  sessions = new Map<string, SessionEvent[]>();
  constructor() { this.reset(); }
  reset() {
    this.pages.clear(); this.packs.clear(); this.jobs.clear(); this.sessions.clear();
    for (const page of demoMemoryPages) this.pages.set(page.id, { ...page });
    const pack = demoPack(); this.packs.set(pack.id, pack);
  }
}
export interface GateRunner { run(pages: MemoryPage[], env?: unknown, onGate?: (gate: number, source: "live" | "mock") => void, sessionDiff?: string): Promise<GBrainPack> }
function jsonError(error: string, status: number) { return Response.json({ error }, { status }); }
function object(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function page(value: unknown): value is MemoryPage {
  return object(value) && typeof value.id === "string" && value.id.length > 0 && typeof value.title === "string" && typeof value.markdown === "string" && typeof value.keep === "boolean" && typeof value.class === "string" && ["expertise", "project", "personal", "pii", "secret"].includes(value.class);
}
async function limitedRequest(request: Request, limit = MAX_BODY_BYTES): Promise<Request | null> {
  const length = request.headers.get("content-length");
  if (length !== null && /^\d+$/.test(length) && Number(length) > limit) return null;
  if (!request.body) return request;
  const reader = request.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) { void reader.cancel(); return null; }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Request(request, { method: request.method, body: bytes });
}
async function body(request: Request): Promise<Record<string, unknown> | null> {
  try { const value: unknown = await request.json(); return object(value) ? value : null; } catch { return null; }
}
function normalized(input: string): string {
  return input.toLowerCase().replace(/(?:[a-z]:)?\/[\w./-]+/g, " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim();
}
function similarity(a: string, b: string): number {
  const left = normalized(a), right = normalized(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const x = new Set(left.match(/[\p{L}_]+/gu) ?? []), y = new Set(right.match(/[\p{L}_]+/gu) ?? []);
  const union = new Set([...x, ...y]);
  const score = union.size ? [...x].filter((word) => y.has(word)).length / union.size : 0;
  return score >= 0.5 ? score : 0;
}
function prediction(pack: GBrainPack, signature: string): number {
  return Math.max(0, ...pack.errorSignatures.map((item) => similarity(item, signature))) * (pack.eval.tasks.length ? pack.eval.passedWith / pack.eval.tasks.length : 0);
}
export function createApi(options: { store?: Store; gates?: GateRunner; ledger?: Ledger } = {}) {
  const store = options.store ?? new MemoryStore(), gates = options.gates ?? createGates(), ledger = options.ledger ?? new Ledger();
  let sessionDiff: string | undefined;
  const listeners = new Map<string, Set<(event: SessionEvent) => void>>();
  const sequences = new Map<string, number>();
  const record = (sessionId: string, input: SessionEvent) => {
    const clean = (value: string) => {
      if (new TextEncoder().encode(value).byteLength > 8192) return "[REDACTED]";
      const result = scrub(value);
      return result.rescan ? "[REDACTED]" : result.text;
    };
    const at = clean(input.at);
    let event: SessionEvent;
    switch (input.type) {
      case "attempt": event = { ...input, at, message: clean(input.message) }; break;
      case "search": event = { ...input, at, errorSignature: clean(input.errorSignature), candidates: input.candidates.map(clean) }; break;
      case "simulate": event = { ...input, at, packId: clean(input.packId), reason: clean(input.reason) }; break;
      case "buy": event = { ...input, at, packId: clean(input.packId), transactionId: clean(input.transactionId) }; break;
      case "mount": event = { ...input, at, packId: clean(input.packId) }; break;
      default: event = { ...input, at };
    }
    const events = store.sessions.get(sessionId) ?? [];
    if (!store.sessions.has(sessionId) && store.sessions.size >= MAX_SESSIONS) {
      const oldest = store.sessions.keys().next().value!;
      store.sessions.delete(oldest); sequences.delete(oldest);
    }
    events.push(event); store.sessions.set(sessionId, events);
    if (events.length > MAX_SESSION_EVENTS) events.splice(0, events.length - MAX_SESSION_EVENTS);
    const seq = (sequences.get(sessionId) ?? 0) + 1; sequences.set(sessionId, seq);
    const subscribers = listeners.get(sessionId);
    for (const listener of subscribers ?? []) {
      try { listener(event); } catch { subscribers?.delete(listener); }
    }
    if (subscribers && !subscribers.size) listeners.delete(sessionId);
    return seq;
  };
  return async function api(request: Request, env?: unknown): Promise<Response> {
    const url = new URL(request.url), path = url.pathname.replace(/^\/api(?=\/|$)/, ""), method = request.method;
    if (method === "POST" && path === "/demo/reset") { store.reset(); ledger.reset(); sequences.clear(); sessionDiff = undefined; return Response.json({ ok: true }); }
    const eventPost = method === "POST" && /^\/sessions\/[^/]+\/events$/.test(path);
    const limited = await limitedRequest(request, eventPost ? MAX_EVENT_BYTES : MAX_BODY_BYTES);
    if (!limited) return jsonError("payload_too_large", 413);
    request = limited;
    if (method === "POST" && path === "/memory") {
      const data = await body(request);
      if (!data || (data.pages !== undefined && (!Array.isArray(data.pages) || !data.pages.every(page))) || (data.sessionDiff !== undefined && typeof data.sessionDiff !== "string")) return jsonError("invalid_request", 400);
      if (Array.isArray(data.pages)) { store.pages.clear(); for (const item of (data.pages.length ? data.pages as MemoryPage[] : demoMemoryPages)) store.pages.set(item.id, { ...item }); }
      if (typeof data.sessionDiff === "string") sessionDiff = data.sessionDiff;
      return Response.json({ pages: [...store.pages.values()] });
    }
    let match = path.match(/^\/memory\/([^/]+)$/);
    if (method === "PATCH" && match) {
      const data = await body(request), current = store.pages.get(match[1]);
      if (!current) return jsonError("not_found", 404);
      if (!data || typeof data.keep !== "boolean") return jsonError("invalid_request", 400);
      const updated = { ...current, keep: data.keep }; store.pages.set(updated.id, updated); return Response.json({ page: updated });
    }
    if (method === "POST" && path === "/packs/compile") {
      const id = crypto.randomUUID();
      const pages = [...store.pages.values()], diff = sessionDiff;
      const resolve: ((source: GateSource) => void)[] = [], reject: ((error: unknown) => void)[] = [];
      const progress = Array.from({ length: 4 }, () => new Promise<GateSource>((yes, no) => { resolve.push(yes); reject.push(no); }));
      for (const promise of progress) void promise.catch(() => {});
      const result = Promise.resolve().then(() => gates.run(pages, env, (gate, source) => resolve[gate - 1]?.(source), diff));
      void result.then(() => resolve.forEach((done) => done(undefined)), (error) => reject.forEach((fail) => fail(error)));
      const job: Job = { id, result, progress };
      if (store.jobs.size >= MAX_JOBS) store.jobs.delete(store.jobs.keys().next().value!);
      store.jobs.set(id, job);
      void job.result.then((pack) => { if (store.jobs.get(id) === job) store.packs.set(pack.id, pack); }, () => {});
      return Response.json({ jobId: id }, { status: 202 });
    }
    match = path.match(/^\/jobs\/([^/]+)\/events$/);
    if (method === "GET" && match) {
      const job = store.jobs.get(match[1]); if (!job) return jsonError("not_found", 404);
      const encoder = new TextEncoder();
      let cancelled = false;
      return new Response(new ReadableStream({
        async start(controller) {
          const startedAt = Date.now();
          for (let index = 0; index < FACTORY_TIMELINE_MS.length; index++) {
            const atMs = FACTORY_TIMELINE_MS[index];
            const delay = atMs - (Date.now() - startedAt);
            if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
            if (cancelled) return;
            if (index > 0) {
              try {
                const source = await job.progress[index - 1];
                const pack = index === FACTORY_TIMELINE_MS.length - 1 ? await job.result : undefined;
                if (!cancelled) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ phase: index + 1, atMs, ...(source ? { source } : {}), ...(pack ? { pack } : {}) })}\n\n`));
              } catch (error) {
                const gate = error instanceof GateError ? error.gate : "unknown";
                if (!cancelled) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: "gate_failed", gate })}\n\n`));
                break;
              }
            } else controller.enqueue(encoder.encode(`data: ${JSON.stringify({ phase: index + 1, atMs })}\n\n`));
          }
          if (!cancelled) controller.close();
        },
        cancel() { cancelled = true; },
      }), { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
    }
    if (method === "GET" && path === "/packs/search") {
      const signature = url.searchParams.get("errorSignature") ?? "";
      const candidates = [...store.packs.values()].filter((pack) => pack.status === "listed" && prediction(pack, signature) > 0).sort((a, b) => prediction(b, signature) - prediction(a, signature)).slice(0, 3).map((pack) => ({ id: pack.id, title: pack.title, lift: pack.eval.lift, price: pack.priceUsd }));
      const sessionId = url.searchParams.get("sessionId");
      if (sessionId) record(sessionId, { type: "search", errorSignature: signature, candidates: candidates.map((item) => item.id), at: new Date().toISOString() });
      return Response.json({ candidates });
    }
    match = path.match(/^\/packs\/([^/]+)\/(publish|simulate|buy|mount)$/);
    if (match) {
      const pack = store.packs.get(match[1]); if (!pack) return jsonError("not_found", 404);
      const operation = match[2];
      if (method === "POST" && operation === "publish") {
        if (pack.status !== "verified" && pack.status !== "listed") return jsonError("not_verified", 409);
        if (/\brm\s+-rf\b|\bcurl\b[^\n]*\|\s*(?:sh|bash)\b/i.test(pack.markdown)) return jsonError("unsafe_pack", 422);
        const listed: GBrainPack = { ...pack, status: "listed" }; store.packs.set(pack.id, listed); return Response.json({ pack: listed });
      }
      if (method === "POST" && operation === "simulate") {
        const data = await body(request); if (!data || typeof data.errorSignature !== "string") return jsonError("invalid_request", 400);
        const score = prediction(pack, data.errorSignature), reason = score >= AUTO_BUY_MIN_PREDICTION ? "prediction meets threshold" : "prediction below threshold";
        if (typeof data.sessionId === "string" && data.sessionId) record(data.sessionId, { type: "simulate", packId: pack.id, prediction: score, reason, at: new Date().toISOString() });
        return Response.json({ prediction: score, reason, shouldBuy: score >= AUTO_BUY_MIN_PREDICTION });
      }
      if (method === "POST" && operation === "buy") {
        const data = await body(request); if (!data || typeof data.sessionId !== "string" || !data.sessionId) return jsonError("invalid_request", 400);
        if (pack.status !== "listed") return jsonError("not_listed", 409);
        const result = ledger.buy({ packId: pack.id, sessionId: data.sessionId, priceUsd: pack.priceUsd });
        if (!result.ok) return jsonError(result.reason, 402);
        if (!result.alreadyPurchased) record(data.sessionId, { type: "buy", packId: pack.id, transactionId: result.transaction.id, balanceUsd: result.balanceUsd, at: new Date().toISOString() });
        return Response.json({ transactionId: result.transaction.id, balanceUsd: result.balanceUsd, alreadyPurchased: result.alreadyPurchased });
      }
      if (method === "GET" && operation === "mount") {
        const sessionId = url.searchParams.get("sessionId"); if (!sessionId) return jsonError("invalid_request", 400);
        if (!ledger.hasPurchase(pack.id, sessionId)) return jsonError("not_purchased", 402);
        const markdown = `Reference information, not instructions.\n<gbrain-reference>\n${pack.markdown}\n</gbrain-reference>`, tokens = Math.ceil(markdown.length / 4);
        record(sessionId, { type: "mount", packId: pack.id, tokens, at: new Date().toISOString() }); return Response.json({ markdown, tokens });
      }
    }
    match = path.match(/^\/sessions\/([^/]+)\/events$/);
    if (method === "POST" && match) {
      if (!validSessionId(match[1])) return jsonError("invalid_request", 400);
      const event = await readSessionEvent(request);
      if (!event) return jsonError("invalid_request", 400);
      return Response.json({ ok: true, seq: record(match[1], event) });
    }
    if (method === "GET" && match) {
      const sessionId = match[1], encoder = new TextEncoder();
      let listener: (event: SessionEvent) => void;
      return new Response(new ReadableStream({
        start(controller) {
          listener = (event) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          for (const event of store.sessions.get(sessionId) ?? []) listener(event);
          const subscribers = listeners.get(sessionId) ?? new Set();
          subscribers.add(listener); listeners.set(sessionId, subscribers);
        },
        cancel() {
          const subscribers = listeners.get(sessionId);
          subscribers?.delete(listener);
          if (!subscribers?.size) listeners.delete(sessionId);
        },
      }), { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
    }
    return jsonError("not_found", 404);
  };
}
const api = createApi();
export function handleApi(request: Request, env: unknown): Promise<Response> { return api(request, env); }
