import { createServer } from 'node:http';
import { constants, existsSync } from 'node:fs';
import { mkdir, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import { createRequestHandler } from 'react-router';
import { createInitialStore, parse, purchase, search } from './dist/core.mjs';
import { LegacyStoreError } from './startup-error.mjs';

const MAX_BYTES = 4 * 1024 * 1024;
const DEV_ORIGIN = 'https://c0mpiled15-dev.bararararatty.workers.dev';
const packageDir = dirname(fileURLToPath(import.meta.url));
const bundledWeb = join(packageDir, 'web');
const WEB_ROOT = existsSync(bundledWeb) ? join(bundledWeb, 'client') : fileURLToPath(new URL('../../build/client/', import.meta.url));
const SERVER_ROOT = existsSync(bundledWeb) ? join(bundledWeb, 'server', 'assets') : fileURLToPath(new URL('../../build/server/assets/', import.meta.url));
const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, names) => plainObject(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
const strings = (value) => Array.isArray(value) && value.every((v) => typeof v === 'string');
const number = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const text = (value) => typeof value === 'string';
const validPage = (v) => keys(v, ['id', 'title', 'markdown', 'links', 'class', 'keep']) && text(v.id) && text(v.title) && text(v.markdown) && strings(v.links) && ['expertise', 'personal', 'customer', 'secret', 'purchased'].includes(v.class) && typeof v.keep === 'boolean';
const validPack = (v) => keys(v, ['id', 'title', 'version', 'domain', 'errorSignatures', 'nodes', 'markdown', 'summary', 'pages', 'scrubbed', 'eval', 'priceUsd', 'author', 'createdAt']) && ['id', 'title', 'version', 'domain', 'markdown', 'summary', 'createdAt'].every((key) => text(v[key])) && strings(v.errorSignatures) && strings(v.nodes) && Array.isArray(v.pages) && v.pages.every((page) => keys(page, ['id', 'markdown']) && text(page.id) && text(page.markdown)) && Array.isArray(v.scrubbed) && v.scrubbed.every((x) => keys(x, ['kind', 'count']) && text(x.kind) && Number.isSafeInteger(x.count) && x.count >= 0) && keys(v.eval, ['without', 'with', 'recorded']) && text(v.eval.without) && text(v.eval.with) && v.eval.recorded === true && number(v.priceUsd) && ['you', 'seed'].includes(v.author);
const validTx = (v) => keys(v, ['id', 'packId', 'sessionId', 'at', 'amountUsd', 'authorUsd', 'feeUsd', 'via', 'result', 'pagesUsed']) && ['id', 'packId', 'sessionId', 'at'].every((key) => text(v[key])) && ['amountUsd', 'authorUsd', 'feeUsd'].every((key) => number(v[key])) && ['web', 'mcp'].includes(v.via) && ['running', 'solved', 'unsolved'].includes(v.result) && strings(v.pagesUsed);
const validSession = (v) => keys(v, ['id', 'startedAt', 'spentUsd', 'calls']) && text(v.id) && text(v.startedAt) && number(v.spentUsd) && Array.isArray(v.calls) && v.calls.every((c) => (keys(c, ['tool', 'at', 'summary']) || keys(c, ['tool', 'at', 'summary', 'txId'])) && ['search', 'buy', 'load'].includes(c.tool) && text(c.at) && text(c.summary) && (c.tool === 'buy' ? text(c.txId) : c.txId === undefined || text(c.txId)));
const uniqueIds = (values) => new Set(values.map((v) => v.id)).size === values.length;
const validStore = (v) => keys(v, ['version', 'rev', 'brain', 'packs', 'wallet', 'ledger', 'sessions']) && v.version === 1 && Number.isSafeInteger(v.rev) && v.rev >= 0 && keys(v.brain, ['pages']) && Array.isArray(v.brain.pages) && v.brain.pages.every(validPage) && uniqueIds(v.brain.pages) && Array.isArray(v.packs) && v.packs.every(validPack) && uniqueIds(v.packs) && keys(v.wallet, ['buyerUsd', 'perPurchaseCapUsd', 'sessionCapUsd']) && ['buyerUsd', 'perPurchaseCapUsd', 'sessionCapUsd'].every((key) => number(v.wallet[key])) && Array.isArray(v.ledger) && v.ledger.every(validTx) && uniqueIds(v.ledger) && Array.isArray(v.sessions) && v.sessions.every(validSession) && uniqueIds(v.sessions);
const legacyStore = (v) => keys(v, ['version', 'brain', 'packs', 'wallet', 'ledger', 'sessions']) && v.version === 1 && plainObject(v.brain) && Array.isArray(v.brain.pages) && Array.isArray(v.packs) && plainObject(v.wallet) && Array.isArray(v.ledger) && Array.isArray(v.sessions);
const id = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
function originAllowed(origin) {
  if (origin === DEV_ORIGIN) return true;
  try { const url = new URL(origin); return ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(url.hostname) && url.origin === origin; } catch { return false; }
}
async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'content_type');
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BYTES) throw new HttpError(413, 'too_large'); chunks.push(chunk); }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); } catch { throw new HttpError(400, 'invalid_json'); }
}
class HttpError extends Error { constructor(status, code) { super(code); this.status = status; } }
export function createClaudeBridge(invoke) {
  return async (input) => {
    if (typeof invoke !== 'function') throw new Error('Claude invocation is not configured');
    return invoke(input);
  };
}
async function readStore(path) {
  let handle;
  try {
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Invalid store file');
    const bytes = Buffer.alloc(MAX_BYTES + 1); const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    if (bytesRead > MAX_BYTES) throw new Error('Store is too large');
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, bytesRead)));
    if (legacyStore(value)) throw new LegacyStoreError(resolve(path));
    if (!validStore(value)) throw new Error('Invalid store file');
    return value;
  } finally { await handle?.close(); }
}
async function saveStore(path, store) {
  if (!validStore(store)) throw new HttpError(400, 'invalid_store');
  const data = JSON.stringify(store);
  if (Buffer.byteLength(data) > MAX_BYTES) throw new HttpError(413, 'too_large');
  const temp = join(dirname(path), `.store-${randomUUID()}.tmp`);
  try { await writeFile(temp, data, { mode: 0o600, flag: 'wx' }); await rename(temp, path); }
  finally { await rm(temp, { force: true }).catch(() => {}); }
}
async function readBrain(dir) {
  const entries = await readdir(dir, { withFileTypes: true }); const files = []; let total = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const handle = await open(join(dir, entry.name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await handle.stat(); if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Invalid brain file');
      const bytes = Buffer.alloc(MAX_BYTES + 1); const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      if (bytesRead > MAX_BYTES) throw new Error('Brain file too large');
      total += bytesRead; if (total > MAX_BYTES) throw new Error('Brain is too large');
      files.push({ name: entry.name, markdown: new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, bytesRead)) });
    } finally { await handle.close(); }
  }
  return parse(files);
}
export async function start({ brainDir, storeDir = process.env.GBRAINX_STORE_DIR ?? join(homedir(), '.gbrainx'), port = 4747, webRoot = WEB_ROOT, serverRoot = SERVER_ROOT } = {}) {
  await mkdir(storeDir, { recursive: true, mode: 0o700 });
  const path = join(storeDir, 'store.json');
  let store;
  try { store = await readStore(path); } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    store = createInitialStore(); if (brainDir) store.brain.pages = await readBrain(brainDir); await saveStore(path, store);
  }
  const clients = new Set(); let queue = Promise.resolve();
  let webHandler;
  const getWebHandler = async () => {
    if (webHandler) return webHandler;
    const files = (await readdir(serverRoot)).filter((name) => /^server-build-[\w-]+\.js$/.test(name));
    if (files.length !== 1) throw new Error('Web server build unavailable');
    const build = await import(pathToFileURL(join(serverRoot, files[0])).href);
    webHandler = createRequestHandler(build, 'production');
    return webHandler;
  };
  const mutate = (fn) => {
    const task = queue.then(async () => { const { next, result, status = 200 } = await fn(store); if (next) { await saveStore(path, next); store = next; for (const client of clients) client.write('event: store\ndata: {}\n\n'); } return { result, status }; });
    queue = task.catch(() => {}); return task;
  };
  const server = createServer(async (req, res) => {
    if (!/^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(req.headers.host ?? '')) { res.writeHead(403); res.end(); return; }
    const origin = req.headers.origin;
    if (origin && !originAllowed(origin)) { res.writeHead(403); res.end(); return; }
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://127.0.0.1'); const route = url.pathname;
      if (req.method === 'GET' && route === '/api/health') return send(200, { ok: true, version: 1 });
      if (req.method === 'GET' && route === '/api/store') { await queue; return send(200, store); }
      if (req.method === 'GET' && route === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(': connected\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
      }
      if (req.method === 'PUT' && route === '/api/store') {
        const data = await readJson(req); if (!validStore(data)) throw new HttpError(400, 'invalid_store');
        const { result } = await mutate(() => ({ next: data, result: { ok: true } })); return send(200, result);
      }
      if (req.method === 'POST' && ['/api/search', '/api/buy', '/api/load'].includes(route)) {
        const data = await readJson(req);
        if (!keys(data, route === '/api/search' ? ['query', 'sessionId'] : ['packId', 'sessionId']) || !id(data.sessionId) || (route === '/api/search' ? !text(data.query) || !data.query.trim() || data.query.length > 4096 : !id(data.packId))) throw new HttpError(400, 'invalid_request');
        const { result, status } = await mutate((current) => {
          const at = new Date().toISOString();
          if (route === '/api/buy') {
            if (current.ledger.some((tx) => tx.packId === data.packId && tx.sessionId === data.sessionId)) return { status: 402, result: { ok: false, reason: 'Pack already purchased in this session' } };
            const result = purchase(current, data.packId, data.sessionId, 'mcp', at, randomUUID()); return result.ok ? { next: result.store, result: { ok: true, tx: result.tx } } : { status: 402, result };
          }
          const existing = current.sessions.find((s) => s.id === data.sessionId);
          const bought = existing?.calls.findLast((c) => c.tool === 'buy' && c.summary === data.packId);
          if (route === '/api/load' && !bought) return { status: 402, result: { error: 'not_purchased' } };
          const pack = current.packs.find((p) => p.id === data.packId);
          if (route === '/api/load' && !pack) return { status: 404, result: { error: 'not_found' } };
          const matches = route === '/api/load' ? current.ledger.filter((tx) => tx.id === bought.txId && tx.packId === data.packId && tx.sessionId === data.sessionId && tx.via === 'mcp') : [];
          if (route === '/api/load' && matches.length !== 1) return { status: 409, result: { error: 'ambiguous_purchase' } };
          const summary = route === '/api/search' ? data.query : data.packId;
          const session = { ...(existing ?? { id: data.sessionId, startedAt: at, spentUsd: 0, calls: [] }), calls: [...(existing?.calls ?? []), { tool: route === '/api/search' ? 'search' : 'load', at, summary }] };
          const ledger = route === '/api/load' ? current.ledger.map((tx) => tx.id === matches[0].id ? { ...tx, result: 'running' } : tx) : current.ledger;
          return { next: { ...current, ledger, sessions: [...current.sessions.filter((s) => s.id !== data.sessionId), session] }, result: route === '/api/search' ? { results: search(data.query, current.packs) } : { markdown: pack.markdown } };
        });
        return send(status, result);
      }
      if (route.startsWith('/api/')) throw new HttpError(404, 'not_found');
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed');
      let name; try { name = decodeURIComponent(route); } catch { throw new HttpError(400, 'invalid_path'); }
      if (name.includes('\0') || name.split('/').includes('..') || name.includes('\\')) throw new HttpError(400, 'invalid_path');
      const root = resolve(webRoot); const file = resolve(root, `.${name}`); if (file !== root && !file.startsWith(root + sep)) throw new HttpError(400, 'invalid_path');
      if (!extname(file)) {
        const handler = await getWebHandler();
        const response = await handler(new Request(new URL(req.url, `http://${req.headers.host}`), { method: req.method, headers: req.headers }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        if (!response.body || req.method === 'HEAD') { res.end(); return; }
        Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res); return;
      }
      const bytes = await readFile(file); const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' }[extname(file)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime }); res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) { if (res.headersSent) { res.destroy(); return; } send(error instanceof HttpError ? error.status : 500, { error: error instanceof HttpError ? error.message : 'internal_error' }); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve(); }); });
  return server;
}
