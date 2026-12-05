import { createServer } from 'node:http';
import { constants, existsSync } from 'node:fs';
import { lstat, mkdir, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import { createRequestHandler } from 'react-router';
import { buildImportFiles, findImportConflicts, createInitialStore, parse, parseStore, serializeStore, buy, hasPurchased, load, recordSearch, search, classify, classifyParagraphs, buildForbiddenDictionary, scrubDetailed } from './dist/core.mjs';
import { LegacyStoreError } from './startup-error.mjs';
import { attackScrub, classifyWithClaude, distillWithClaude } from './gates.mjs';
import { evaluateKnowledge } from './evaluation.mjs';
import { selectLlm } from './claude.mjs';

const MAX_BYTES = 4 * 1024 * 1024;
const DEV_ORIGIN = 'https://c0mpiled15-dev.bararararatty.workers.dev';
const packageDir = dirname(fileURLToPath(import.meta.url));
const bundledWeb = join(packageDir, 'web');
const WEB_ROOT = existsSync(bundledWeb) ? join(bundledWeb, 'client') : fileURLToPath(new URL('../../build/client/', import.meta.url));
const SERVER_ROOT = existsSync(bundledWeb) ? join(bundledWeb, 'server', 'assets') : fileURLToPath(new URL('../../build/server/assets/', import.meta.url));
const plainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, names) => plainObject(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
const text = (value) => typeof value === 'string';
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
export async function importPack(store, packId, to = join(homedir(), 'brain'), force = false) {
  const pack = store.packs.find((item) => item.id === packId);
  if (!pack) throw new HttpError(404, 'not_found');
  const tx = store.ledger.find((item) => item.packId === packId);
  if (!tx) throw new HttpError(402, 'not_purchased');
  const files = buildImportFiles(pack, tx.at);
  const target = resolve(to);
  const packDir = join(target, 'packs', pack.id);
  let entries = [];
  try { entries = await readdir(packDir); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const conflicts = findImportConflicts(files, entries.map((name) => `packs/${pack.id}/${name}`));
  if (conflicts.length && !force) return { ok: false, conflicts: conflicts.map((name) => join(target, name)) };
  for (const dir of [target, join(target, 'packs'), packDir]) {
    try { if ((await lstat(dir)).isSymbolicLink()) throw new Error('Symlink in import path'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  for (const file of files) {
    try { if (!(await lstat(join(target, file.path))).isFile()) throw new HttpError(409, 'invalid_import_destination'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  await mkdir(packDir, { recursive: true });
  for (const file of files) {
    const destination = join(target, file.path);
    const handle = await open(destination, constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW | (force ? constants.O_TRUNC : constants.O_EXCL), 0o600);
    try { await handle.writeFile(file.markdown); } finally { await handle.close(); }
  }
  return { ok: true, files: files.map((file) => join(target, file.path)), nextCommand: `gbrain import '${target.replaceAll("'", "'\\''")}' --no-embed` };
}
export async function importFromStore(packId, to, force, storeDir = process.env.GBRAINX_STORE_DIR ?? join(homedir(), '.gbrainx')) {
  return importPack(await readStore(join(storeDir, 'store.json')), packId, to, force);
}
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
    return parseStore(JSON.stringify(value));
  } finally { await handle?.close(); }
}
async function saveStore(path, store) {
  let data; try { data = serializeStore(store); } catch { throw new HttpError(400, 'invalid_store'); }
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
export async function start({ brainDir, storeDir = process.env.GBRAINX_STORE_DIR ?? join(homedir(), '.gbrainx'), port = 4747, webRoot = WEB_ROOT, serverRoot = SERVER_ROOT, claudeRun } = {}) {
  const selectedLlm = selectLlm();
  claudeRun ??= selectedLlm;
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
      if (req.method === 'GET' && route === '/api/store') {
        await queue;
        const packs = store.packs.map((pack) => {
          if (hasPurchased(store, pack.id)) return pack;
          const { markdown, summary, pages, content, ...metadata } = pack;
          return metadata;
        });
        return send(200, { ...store, packs });
      }
      if (req.method === 'GET' && route === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(': connected\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
      }
      if (req.method === 'PUT' && route === '/api/store') {
        const data = await readJson(req); try { parseStore(JSON.stringify(data)); } catch { throw new HttpError(400, 'invalid_store'); }
        const { result } = await mutate(() => ({ next: data, result: { ok: true } })); return send(200, result);
      }
      if (req.method === 'POST' && ['/api/claude/classify', '/api/claude/scrub', '/api/claude/distill', '/api/claude/evaluate'].includes(route)) {
        const data = await readJson(req);
        const runOptions = claudeRun ? { runClaude: claudeRun } : {};
        await queue;
        const eligiblePages = store.brain.pages.filter((page) => page.keep && page.class === 'expertise' && classify(page) === 'expertise');
        const excluded = store.brain.pages.filter((page) => !page.keep || page.class !== 'expertise' || classify(page) !== 'expertise');
        const excludedIds = new Set(excluded.map((page) => page.id));
        const counts = new Map();
        for (const page of store.brain.pages) counts.set(page.id, (counts.get(page.id) ?? 0) + 1);
        const eligibleIds = new Set(eligiblePages.filter((page) => !excludedIds.has(page.id) && counts.get(page.id) === 1).map((page) => page.id));
        if (route === '/api/claude/scrub') {
          if (!keys(data, ['markdown', 'forbiddenTerms']) || !text(data.markdown) || !Array.isArray(data.forbiddenTerms) || data.forbiddenTerms.length > 1000 || !data.forbiddenTerms.every((term) => text(term) && term.length > 0 && term.length <= 1024)) throw new HttpError(400, 'invalid_request');
          const dictionary = buildForbiddenDictionary(excluded, [data.markdown]);
          dictionary.terms = [...new Set([...dictionary.terms, ...data.forbiddenTerms])].sort((a, b) => b.length - a.length);
          const cleaned = scrubDetailed(data.markdown, dictionary);
          if (cleaned.remaining) return send(200, { ok: false, code: 'needs_review' });
          const result = await attackScrub(cleaned.markdown, runOptions);
          return send(200, { ...result, fallback: cleaned });
        }
        if (route === '/api/claude/evaluate') {
          if (!keys(data, ['packId', 'version', 'task', 'markdown', 'keywords']) || !id(data.packId) || !text(data.version) || !data.version || !text(data.task) || !data.task.trim() || !text(data.markdown) || !data.markdown.trim() || !Array.isArray(data.keywords) || data.keywords.length < 2 || data.keywords.length > 3 || !data.keywords.every((word) => text(word) && word.trim())) throw new HttpError(400, 'invalid_request');
          const dictionary = buildForbiddenDictionary(excluded, [data.task, data.markdown, ...data.keywords]);
          if ([data.task, data.markdown, ...data.keywords].some((value) => { const result = scrubDetailed(value, dictionary); return result.remaining || result.changes.length; })) return send(200, { ok: false, code: 'sensitive_input' });
          return send(200, await evaluateKnowledge(data, { storeDir, forbiddenTerms: dictionary.terms, ...(claudeRun ? { run: claudeRun } : {}) }));
        }
        const all = classifyParagraphs(store.brain.pages);
        const allowed = all.filter((paragraph) => paragraph.keep && paragraph.class === 'expertise' && eligibleIds.has(paragraph.pageId));
        const dictionary = buildForbiddenDictionary(excluded, allowed.map((paragraph) => paragraph.markdown));
        const clean = (paragraph) => { const result = scrubDetailed(paragraph.markdown, dictionary); return result.remaining ? null : { ...paragraph, markdown: result.markdown }; };
        if (route === '/api/claude/classify') {
          if (!keys(data, ['pageId']) || !id(data.pageId)) throw new HttpError(400, 'invalid_request');
          const page = store.brain.pages.find((item) => item.id === data.pageId);
          if (!page) throw new HttpError(404, 'not_found');
          const source = all.filter((paragraph) => paragraph.pageId === page.id);
          const eligible = allowed.filter((paragraph) => paragraph.pageId === page.id).map(clean);
          if (eligible.some((paragraph) => paragraph === null)) return send(200, { ok: false, code: 'needs_review', fallback: source });
          if (!eligible.length) return send(200, { ok: true, paragraphs: source });
          const result = await classifyWithClaude({ id: page.id }, eligible, runOptions);
          if (!result.ok) return send(200, { ...result, fallback: source });
          const byId = new Map(result.paragraphs.map((paragraph) => [paragraph.id, paragraph]));
          return send(200, { ok: true, paragraphs: source.map((paragraph) => byId.has(paragraph.id) ? { ...byId.get(paragraph.id), markdown: paragraph.markdown } : paragraph) });
        }
        if (!keys(data, ['paragraphIds']) || !Array.isArray(data.paragraphIds) || data.paragraphIds.length > 10000 || !data.paragraphIds.every((value) => text(value) && value.length > 0 && value.length <= 256) || new Set(data.paragraphIds).size !== data.paragraphIds.length) throw new HttpError(400, 'invalid_request');
        const selected = data.paragraphIds.map((id) => allowed.find((paragraph) => paragraph.id === id));
        if (selected.some((paragraph) => !paragraph)) return send(200, { ok: false, code: 'needs_review' });
        const cleaned = selected.map(clean);
        if (cleaned.some((paragraph) => paragraph === null)) return send(200, { ok: false, code: 'needs_review' });
        const result = await distillWithClaude(cleaned, { ...runOptions, forbiddenTerms: dictionary.terms });
        if (!result.ok) return send(200, result);
        const outputs = [...Object.values(result.fields).flat().map((entry) => entry.text), ...result.errorSignatures];
        if (outputs.some((value) => { const check = scrubDetailed(value, dictionary); return check.remaining || check.changes.length; })) return send(200, { ok: false, code: 'needs_review' });
        return send(200, result);
      }
      if (req.method === 'POST' && route === '/api/import') {
        const data = await readJson(req);
        if (!plainObject(data) || !id(data.packId) || (data.to !== undefined && (typeof data.to !== 'string' || !data.to)) || (data.force !== undefined && typeof data.force !== 'boolean') || Object.keys(data).some((key) => !['packId', 'to', 'force'].includes(key))) throw new HttpError(400, 'invalid_request');
        await queue;
        const result = await importPack(store, data.packId, data.to, data.force);
        return send(result.ok ? 200 : 409, result);
      }
      if (req.method === 'POST' && ['/api/search', '/api/buy', '/api/load'].includes(route)) {
        const data = await readJson(req);
        if (!plainObject(data) || !id(data.sessionId) || (route === '/api/search' ? !keys(data, ['query', 'sessionId']) || !text(data.query) || !data.query.trim() || data.query.length > 4096 : !id(data.packId) || Object.keys(data).some((key) => !(route === '/api/buy' ? ['packId', 'sessionId', 'score'] : ['packId', 'sessionId', 'page']).includes(key))) || (route === '/api/buy' && (typeof data.score !== 'number' || !Number.isFinite(data.score))) || (route === '/api/load' && data.page !== undefined && !text(data.page))) throw new HttpError(400, 'invalid_request');
        const { result, status } = await mutate((current) => {
          const at = new Date().toISOString();
          if (route === '/api/buy') {
            const result = buy(current, data.packId, data.sessionId, 'mcp', at, randomUUID(), current.rev, data.score);
            return result.ok ? { next: result.store, result: { ok: true, tx: result.tx, alreadyPurchased: result.alreadyPurchased } } : { status: result.code === 'pack_not_found' ? 404 : 402, result };
          }
          if (route === '/api/search') return { next: recordSearch(current, data.sessionId, data.query, at), result: { results: search(data.query, current) } };
          const result = load(current, data.packId, data.page);
          if (!result.ok) return { status: result.code === 'not_purchased' ? 402 : 404, result: { error: result.code } };
          const pack = current.packs.find((item) => item.id === data.packId);
          const tx = current.ledger.find((item) => item.packId === data.packId);
          return { result: { markdown: result.content, packId: pack.id, version: pack.version, purchasedAt: tx.at, pages: result.pages ?? [] } };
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
