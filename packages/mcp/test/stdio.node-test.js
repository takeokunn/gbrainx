import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pack = { id: 'pack', title: 'Pack', description: 'A pack', priceUsd: 0.5 };

test('help describes the stdio server and exits', () => {
  const cli = spawnSync(process.execPath, ['bin.js', '--help'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 5000 });
  assert.equal(cli.status, 0);
  assert.match(cli.stdout, /Usage: npx -y @takeokunn\/gbrainx-mcp/);
  assert.match(cli.stdout, /GBRAINX_API_URL/);
  assert.equal(cli.stderr, '');
});

test('stdio tools enforce matching and budget and use one session', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'gbrainx-mcp-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  let score = 0.4, bought = false, deny = false;
  let pauseBuy = false, releaseBuy, buyStarted;
  const calls = [];
  const api = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = JSON.parse(body);
    calls.push({ path: req.url, ...data });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/search') return res.end(JSON.stringify({ results: [{ ...pack, score, owned: bought }] }));
    if (req.url === '/api/buy') {
      if (typeof data.score !== 'number' || data.score < 0.5) { res.statusCode = 402; return res.end(JSON.stringify({ ok: false, code: 'low_score', needsApproval: true })); }
      if (deny) { res.statusCode = 402; return res.end(JSON.stringify(deny)); }
      if (pauseBuy) { buyStarted(); await new Promise((resolve) => { releaseBuy = resolve; }); }
      bought = true; return res.end(JSON.stringify({ ok: true, tx: { id: 'tx' } }));
    }
    if (!bought) { res.statusCode = 402; return res.end(JSON.stringify({ error: 'not purchased' })); }
    return res.end(JSON.stringify({ packId: 'pack', version: '1.0', purchasedAt: '2026-01-01', pages: data.page ? [] : ['page', '日本語 page'], markdown: data.page ? 'page reference' : 'reference' }));
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => api.close());
  const child = spawn(process.execPath, ['bin.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, HOME: home, GBRAINX_API_URL: `http://127.0.0.1:${api.address().port}` } });
  t.after(() => child.kill());
  const responses = new Map();
  createInterface({ input: child.stdout }).on('line', (line) => { const data = JSON.parse(line); responses.get(data.id)?.(data); });
  let id = 0;
  async function rpc(method, params) {
    const requestId = ++id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('MCP response timeout')), 5000);
      responses.set(requestId, (response) => { clearTimeout(timer); responses.delete(requestId); resolve(response); });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params })}\n`);
    });
  }
  async function tool(name, args) { return (await rpc('tools/call', { name: `gbrainx.${name}`, arguments: args })).result; }
  const body = (value) => JSON.parse(value.content[0].text);
  const initialized = (await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).result;
  assert.deepEqual(initialized.serverInfo, { name: 'gbrainx-mcp', version: '0.1.5' });
  assert.match(initialized.instructions, /payment|webhook|migration/i);
  assert.match(initialized.instructions, /1.?2/);
  assert.match(initialized.instructions, /search[\s\S]*buy[\s\S]*load/i);
  assert.match(initialized.instructions, /needsApproval/);
  // Without these, headless Claude Code stops before buying to ask for consent the user already gave.
  assert.match(initialized.instructions, /pre-approved/);
  assert.match(initialized.instructions, /auto-approval caps/);
  assert.match(initialized.instructions, /server enforces those caps/);
  assert.match(initialized.instructions, /no real payment/);
  assert.match(initialized.instructions, /call buy without asking the user/);
  assert.match(initialized.instructions, /Ask the user only when buy returns needsApproval: true/);
  const listed = (await rpc('tools/list')).result.tools;
  assert.deepEqual(listed.map((item) => item.name), ['gbrainx.search', 'gbrainx.buy', 'gbrainx.load']);
  assert.match(listed[0].description, /symptom/i);
  assert.match(listed[0].description, /0\.5/);
  assert.match(listed[1].description, /0\.5/);
  assert.match(listed[1].description, /needsApproval/);
  assert.match(listed[1].description, /pre-approved/);
  assert.match(listed[1].description, /server enforces[\s\S]*per-purchase and session caps/);
  assert.match(listed[1].description, /without asking the user/);
  assert.match(listed[0].description, /pre-approved/);
  assert.match(listed[2].description, /summary/i);
  assert.match(listed[2].description, /page/i);
  assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: true, reason: 'low_score', nextStep: 'Search again using words that describe the error symptoms.' });
  assert.equal((await tool('load', { packId: 'pack' })).isError, true);
  const lowHit = body(await tool('search', { query: 'failure' }))[0];
  assert.equal(lowHit.score, 0.4);
  assert.match(lowHit.hint, /search.*short.*symptom/i);
  assert.equal(Object.hasOwn(lowHit, 'nextStep'), false);
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, true);
  assert.equal(calls.filter((call) => call.path === '/api/buy').length, 2);
  score = 0.5;
  const eligibleHit = body(await tool('search', { query: 'failure' }))[0];
  assert.equal(eligibleHit.score, 0.5);
  assert.equal(Object.hasOwn(eligibleHit, 'hint'), false);
  assert.match(eligibleHit.nextStep, /gbrainx\.buy without asking the user/);
  for (const [code, nextStep] of [
    ['over_purchase_cap', 'Ask the user for approval before exceeding the per-purchase limit.'],
    ['over_session_cap', 'Ask the user for approval before exceeding the session limit.'],
    ['insufficient_balance', 'Ask the user to provide sufficient balance before buying.'],
    ['unexpected_code', 'Ask the user to review the purchase before trying again.'],
  ]) {
    deny = { ok: false, code, needsApproval: true };
    assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: true, reason: code, nextStep });
  }
  deny = { ok: false, code: 'revision_conflict' };
  assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: false, reason: 'revision_conflict', nextStep: 'Retry gbrainx.buy once.' });
  for (const code of ['invalid_amount', 'duplicate_tx_id']) {
    deny = { ok: false, code, needsApproval: false };
    const refused = body(await tool('buy', { packId: 'pack' }));
    assert.equal(refused.reason, code);
    assert.equal(refused.needsApproval, false);
  }
  deny = { ok: false, code: 'unexpected_code', needsApproval: 'true' };
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, false);
  deny = { ok: false };
  assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: false, reason: 'Purchase refused', nextStep: 'Ask the user to review the purchase before trying again.' });
  deny = { ok: false, reason: 'Legacy refusal' };
  assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: false, reason: 'Legacy refusal', nextStep: 'Ask the user to review the purchase before trying again.' });
  deny = false;
  pauseBuy = true;
  const started = new Promise((resolve) => { buyStarted = resolve; });
  const buying = tool('buy', { packId: 'pack' });
  await started;
  score = 0.4;
  const searchesBefore = calls.filter((call) => call.path === '/api/search').length;
  const searching = tool('search', { query: 'later search' });
  // An ordered ping proves the pending tool request reached the MCP server.
  await rpc('ping');
  assert.equal(calls.filter((call) => call.path === '/api/search').length, searchesBefore);
  releaseBuy();
  assert.deepEqual(body(await buying), { bought: true });
  assert.equal(body(await searching)[0].score, 0.4);
  const ownedHit = body(await tool('search', { query: 'owned' }))[0];
  assert.equal(ownedHit.owned, true);
  assert.equal(ownedHit.score, 0.4);
  assert.equal(Object.hasOwn(ownedHit, 'hint'), false);
  assert.equal(Object.hasOwn(ownedHit, 'nextStep'), false);
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, true);
  assert.match((await tool('load', { packId: 'pack' })).content[0].text, /<gbrain-reference>\nreference\n詳しくは.*page\n<\/gbrain-reference>/);
  assert.match((await tool('load', { packId: 'pack', page: 'page' })).content[0].text, /<gbrain-reference>\npage reference\n<\/gbrain-reference>/);
  assert.match((await tool('load', { packId: 'pack', page: '日本語 page' })).content[0].text, /<gbrain-reference>\npage reference\n<\/gbrain-reference>/);
  let loadCalls = calls.filter((call) => call.path === '/api/load').length;
  assert.match((await tool('load', { packId: 'pack' })).content[0].text, /page, 日本語 page/);
  await tool('load', { packId: 'pack', page: 'page' });
  await tool('load', { packId: 'pack', page: '日本語 page' });
  assert.equal(calls.filter((call) => call.path === '/api/load').length, loadCalls);
  const manifest = JSON.parse(await readFile(join(home, '.gbrainx/cache/pack@1.0/manifest.json'), 'utf8'));
  assert.equal(Object.keys(manifest.files).length, 3);
  assert.equal(await readFile(join(home, '.gbrainx/cache/pack@1.0/pages/日本語 page.md'), 'utf8'), 'page reference');
  await writeFile(join(home, '.gbrainx/cache/pack@1.0/pages/page.md'), 'tampered');
  assert.match((await tool('load', { packId: 'pack' })).content[0].text, /reference/);
  assert.equal(calls.filter((call) => call.path === '/api/load').length, ++loadCalls);
  assert.equal((await tool('load', { packId: '../escape' })).isError, true);
  assert.equal((await tool('load', { packId: 'pack', page: '../escape' })).isError, true);
  const outside = join(home, 'outside');
  await writeFile(outside, 'untouched');
  await symlink(outside, join(home, '.gbrainx/cache/pack@1.0/pages/linked.md'));
  assert.equal((await tool('load', { packId: 'pack', page: 'linked' })).isError, true);
  assert.equal(await readFile(outside, 'utf8'), 'untouched');
  assert.equal(new Set(calls.map((call) => call.sessionId)).size, 1);
});
