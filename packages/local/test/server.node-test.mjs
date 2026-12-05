import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { get } from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClaudeBridge, start } from '../server.mjs';

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-test-'));
  const server = await start({ storeDir: dir, port: 0 });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { dir, server, base, close: async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await rm(dir, { recursive: true, force: true }); } };
}
const post = (base, path, data) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

test('start rejects an invalid LLM backend', async () => {
  const previous = process.env.GBRAINX_LLM;
  process.env.GBRAINX_LLM = 'invalid';
  try { await assert.rejects(start(), /GBRAINX_LLM must be claude or codex/); }
  finally { if (previous === undefined) delete process.env.GBRAINX_LLM; else process.env.GBRAINX_LLM = previous; }
});

test('both entry points print help without creating a store', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-help-'));
  try {
    const store = join(dir, 'not-created');
    for (const entry of ['../bin/gbrainx.mjs', '../pack-entry.mjs']) {
      const cli = spawnSync(process.execPath, [fileURLToPath(new URL(entry, import.meta.url)), '--help'], {
        env: { ...process.env, GBRAINX_STORE_DIR: store }, encoding: 'utf8', timeout: 5000,
      });
      assert.equal(cli.status, 0);
      assert.match(cli.stdout, /Usage: npx @takeokunn\/gbrainx \[brain-directory\]/);
      assert.match(cli.stdout, /GBRAINX_STORE_DIR/);
      assert.equal(cli.stderr, '');
    }
    await assert.rejects(readFile(join(store, 'store.json')), { code: 'ENOENT' });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Claude bridge accepts a substitute and refuses an unconfigured invocation', async () => {
  const input = { prompt: 'example', schema: { type: 'object' } };
  const seen = [];
  const bridge = createClaudeBridge(async (value) => { seen.push(value); return { ok: true }; });
  assert.deepEqual(await bridge(input), { ok: true });
  assert.deepEqual(seen, [input]);
  await assert.rejects(createClaudeBridge()(input), /not configured/);
});

test('serves the built demo HTML and its client entry', async () => {
  const f = await fixture();
  try {
    const response = await fetch(f.base + '/demo');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    const html = await response.text();
    assert.match(html, /GbrainX/);
    const entry = html.match(/(?:src|href)="(\/assets\/entry\.client-[^"]+\.js)"/);
    assert.ok(entry, 'HTML must reference the built client entry');
    const script = await fetch(f.base + entry[1]);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /javascript/);
  } finally { await f.close(); }
});

test('search, purchase, load, SSE, and restart preserve state', async () => {
  const f = await fixture();
  try {
    assert.deepEqual(await (await fetch(f.base + '/api/health')).json(), { ok: true, version: 1 });
    const sse = await fetch(f.base + '/api/events'); const reader = sse.body.getReader(); await reader.read();
    const found = await (await post(f.base, '/api/search', { query: 'webhook signature', sessionId: 'session' })).json();
    assert.equal(found.results[0].id, 'stripe-webhook-signature-errors');
    assert.match(new TextDecoder().decode((await reader.read()).value), /event: store/);
    assert.equal((await post(f.base, '/api/load', { packId: found.results[0].id, sessionId: 'session' })).status, 402);
    const requests = await Promise.all(Array.from({ length: 3 }, () => post(f.base, '/api/buy', { packId: found.results[0].id, sessionId: 'session', score: found.results[0].score })));
    assert.deepEqual(requests.map((r) => r.status).sort(), [200, 200, 200]);
    const beforeLoad = JSON.parse(await readFile(join(f.dir, 'store.json'), 'utf8'));
    beforeLoad.ledger[0].result = 'solved';
    const update = await fetch(f.base + '/api/store', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(beforeLoad) });
    assert.equal(update.status, 200);
    const load = await post(f.base, '/api/load', { packId: found.results[0].id, sessionId: 'session' });
    const summary = await load.json();
    assert.match(summary.markdown, /webhook/i);
    assert.ok(summary.pages.length > 0);
    const other = await (await post(f.base, '/api/search', { query: 'webhook signature', sessionId: 'other' })).json();
    assert.equal(other.results[0].owned, true);
    assert.equal('markdown' in other.results[0], false);
    const page = await post(f.base, '/api/load', { packId: found.results[0].id, sessionId: 'other', page: summary.pages[0] });
    assert.equal(page.status, 200);
    assert.equal(typeof (await page.json()).markdown, 'string');
    const stored = await (await fetch(f.base + '/api/store')).json();
    assert.equal(stored.wallet.buyerUsd, 9.5); assert.equal(stored.ledger.length, 1); assert.equal(stored.ledger[0].result, 'solved');
    await reader.cancel(); f.server.closeAllConnections(); await new Promise((done) => f.server.close(done));
    const restarted = await start({ storeDir: f.dir, port: 0 });
    const restored = await (await fetch(`http://127.0.0.1:${restarted.address().port}/api/store`)).json();
    assert.deepEqual(restored, stored); restarted.closeAllConnections(); await new Promise((done) => restarted.close(done));
  } finally { await f.close(); }
});

test('store response excludes unpurchased pack content and reveals purchased content', async () => {
  const f = await fixture();
  try {
    const original = JSON.parse(await readFile(join(f.dir, 'store.json'), 'utf8'));
    const before = await (await fetch(f.base + '/api/store')).json();
    assert.equal(before.packs.length, original.packs.length);
    for (const pack of before.packs) {
      for (const field of ['markdown', 'summary', 'pages', 'content']) assert.equal(Object.hasOwn(pack, field), false);
    }
    const packId = original.packs[0].id;
    assert.equal((await post(f.base, '/api/buy', { packId, sessionId: 'buyer', score: 1 })).status, 200);
    const after = await (await fetch(f.base + '/api/store')).json();
    assert.deepEqual(after.packs[0], original.packs[0]);
    for (const field of ['markdown', 'summary', 'pages', 'content']) assert.equal(Object.hasOwn(after.packs[1], field), false);
  } finally { await f.close(); }
});

test('rejects untrusted origin, host, malformed and oversized input', async () => {
  const f = await fixture();
  try {
    assert.equal((await fetch(f.base + '/api/store', { headers: { Origin: 'https://evil.example' } })).status, 403);
    const hostStatus = await new Promise((resolve, reject) => get(f.base + '/api/store', { headers: { host: 'evil.example' } }, (response) => { response.resume(); resolve(response.statusCode); }).on('error', reject));
    assert.equal(hostStatus, 403);
    const allowed = await fetch(f.base + '/api/health', { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const dev = 'https://c0mpiled15-dev.bararararatty.workers.dev';
    assert.equal((await fetch(f.base + '/api/health', { headers: { Origin: dev } })).headers.get('access-control-allow-origin'), dev);
    assert.equal((await fetch(f.base + '/api/store', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{' })).status, 400);
    assert.equal((await fetch(f.base + '/api/store', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await post(f.base, '/api/search', { query: 'x'.repeat(4 * 1024 * 1024), sessionId: 'x' })).status, 413);
    assert.equal((await post(f.base, '/api/buy', { packId: '../bad', sessionId: 'x' })).status, 400);
    assert.equal((await post(f.base, '/api/search', { query: 'x', sessionId: 'x', extra: true })).status, 400);
  } finally { await f.close(); }
});

test('persists purchased pages and validates pack pages', async () => {
  const f = await fixture();
  try {
    const store = JSON.parse(await readFile(join(f.dir, 'store.json'), 'utf8'));
    store.brain.pages.push({ id: 'purchased', title: 'Purchased', markdown: 'content', links: [], class: 'purchased', keep: true });
    store.packs[0].pages = [{ id: 'page', markdown: 'content' }];
    const put = (value) => fetch(f.base + '/api/store', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
    assert.equal((await put(store)).status, 200);
    assert.deepEqual(JSON.parse(await readFile(join(f.dir, 'store.json'), 'utf8')), store);
    store.packs[0].pages[0].markdown = 42;
    assert.equal((await put(store)).status, 400);
  } finally { await f.close(); }
});

test('imports purchased pages, refuses conflicts without writes, and permits force', async () => {
  const f = await fixture();
  try {
    const store = JSON.parse(await readFile(join(f.dir, 'store.json'), 'utf8'));
    const pack = store.packs[0];
    pack.pages = [{ id: 'first', markdown: '# First\n[[second]]' }, { id: 'second', markdown: '# Second' }, { id: '日本語', markdown: '日本語の本文' }];
    await fetch(f.base + '/api/store', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(store) });
    const to = join(f.dir, 'brain');
    assert.equal((await post(f.base, '/api/import', { packId: pack.id, to })).status, 402);
    assert.equal((await post(f.base, '/api/buy', { packId: pack.id, sessionId: 'import-test', score: 1 })).status, 200);
    const japanese = await post(f.base, '/api/load', { packId: pack.id, sessionId: 'import-test', page: '日本語' });
    assert.equal(japanese.status, 200);
    assert.equal((await japanese.json()).markdown, '日本語の本文');
    const imported = await post(f.base, '/api/import', { packId: pack.id, to });
    assert.equal(imported.status, 200);
    assert.match((await imported.json()).nextCommand, /gbrain import .* --no-embed/);
    const first = join(to, 'packs', pack.id, 'first.md');
    assert.match(await readFile(first, 'utf8'), /source: gbrainx[\s\S]*\[\[second\]\]/);
    const index = join(to, 'packs', pack.id, 'index.md');
    assert.match(await readFile(index, 'utf8'), /\[\[first\]\]/);
    await writeFile(first, 'unchanged');
    const conflict = await post(f.base, '/api/import', { packId: pack.id, to });
    assert.equal(conflict.status, 409);
    assert.ok((await conflict.json()).conflicts.includes(first));
    assert.equal(await readFile(first, 'utf8'), 'unchanged');
    assert.equal((await post(f.base, '/api/import', { packId: pack.id, to, force: true })).status, 200);
    assert.match(await readFile(first, 'utf8'), /\[\[second\]\]/);
    await writeFile(index, 'preserve index');
    const second = join(to, 'packs', pack.id, 'second.md');
    const target = join(f.dir, 'symlink-target');
    await writeFile(target, 'preserve target');
    await rm(second);
    await symlink(target, second);
    assert.equal((await post(f.base, '/api/import', { packId: pack.id, to, force: true })).status, 409);
    assert.equal(await readFile(index, 'utf8'), 'preserve index');
    assert.equal(await readFile(target, 'utf8'), 'preserve target');
  } finally { await f.close(); }
});

test('refuses a symlink as the persisted store', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-test-'));
  try {
    await writeFile(join(dir, 'target'), '{}');
    await symlink(join(dir, 'target'), join(dir, 'store.json'));
    await assert.rejects(start({ storeDir: dir, port: 0 }));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('refuses a legacy store without overwriting it', async () => {
  const f = await fixture();
  try {
    f.server.closeAllConnections(); await new Promise((done) => f.server.close(done));
    const path = join(f.dir, 'store.json');
    const legacy = JSON.parse(await readFile(path, 'utf8'));
    delete legacy.rev;
    const raw = JSON.stringify(legacy);
    await writeFile(path, raw);
    await assert.rejects(start({ storeDir: f.dir, port: 0 }));
    assert.equal(await readFile(path, 'utf8'), raw);
  } finally { await f.close(); }
});

test('prints a shell-safe move command for a legacy store without changing its bytes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gbrainx-test-'));
  const dir = join(root, "space ' `literal` $(literal)\nline");
  try {
    await mkdir(dir);
    const source = join(dir, 'store.json');
    const legacy = { version: 1, brain: { pages: [] }, packs: [], wallet: {}, ledger: [], sessions: [] };
    const raw = JSON.stringify(legacy);
    await writeFile(source, raw);
    const cli = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/gbrainx.mjs', import.meta.url))], {
      env: { ...process.env, GBRAINX_STORE_DIR: dir }, encoding: 'utf8', timeout: 20_000,
    });
    assert.equal(cli.status, 1);
    assert.equal(cli.stdout, '');
    const lines = cli.stderr.trimEnd().split('\n');
    assert.equal(lines[0], `旧形式の Store: ${JSON.stringify(source)}`);
    assert.match(lines[1], /^mv -n -- /);
    assert.equal(lines[2], '移動後に起動し直してください。');
    const parsed = spawnSync('/bin/zsh', ['-c', `printf '%s\\0' ${lines[1].slice('mv -n -- '.length)}`], { encoding: 'utf8' });
    assert.equal(parsed.status, 0);
    const [from, to, extra] = parsed.stdout.split('\0');
    assert.equal(from, source);
    assert.match(to, /\.legacy-[a-f0-9-]+$/);
    assert.equal(to.slice(0, source.length), source);
    assert.equal(extra, '');
    assert.equal(await readFile(source, 'utf8'), raw);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('imports a brain on first start and refuses malformed persisted data', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-test-')); const brain = join(dir, 'brain'); const data = join(dir, 'data');
  try {
    await mkdir(brain); await writeFile(join(brain, 'skill.md'), '# Skill\n[[other]]');
    const server = await start({ storeDir: data, brainDir: brain, port: 0 });
    const store = await (await fetch(`http://127.0.0.1:${server.address().port}/api/store`)).json();
    assert.equal(store.brain.pages[0].id, 'skill'); assert.deepEqual(store.brain.pages[0].links, ['other']);
    server.closeAllConnections(); await new Promise((done) => server.close(done));
    assert.equal(JSON.parse(await readFile(join(data, 'store.json'), 'utf8')).version, 1);
    await writeFile(join(data, 'store.json'), '{');
    await assert.rejects(start({ storeDir: data, port: 0 }));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
