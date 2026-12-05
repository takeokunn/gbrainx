import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

const pack = { id: 'pack', title: 'Pack', priceUsd: 0.5, eval: { without: '0/3', with: '3/3', recorded: true } };

test('help describes the stdio server and exits', () => {
  const cli = spawnSync(process.execPath, ['bin.js', '--help'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 5000 });
  assert.equal(cli.status, 0);
  assert.match(cli.stdout, /Usage: gbrainx-mcp/);
  assert.match(cli.stdout, /GBRAINX_API_URL/);
  assert.equal(cli.stderr, '');
});

test('stdio tools enforce matching and budget and use one session', async (t) => {
  let score = 0.4, bought = false, deny = false;
  let pauseBuy = false, releaseBuy, buyStarted;
  const calls = [];
  const api = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = JSON.parse(body);
    calls.push({ path: req.url, ...data });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/search') return res.end(JSON.stringify({ results: [{ pack, score }] }));
    if (req.url === '/api/buy') {
      if (deny) { res.statusCode = 402; return res.end(JSON.stringify({ reason: 'Session cap exceeded' })); }
      if (pauseBuy) { buyStarted(); await new Promise((resolve) => { releaseBuy = resolve; }); }
      bought = true; return res.end(JSON.stringify({ ok: true, tx: { id: 'tx' } }));
    }
    if (!bought) { res.statusCode = 402; return res.end(JSON.stringify({ error: 'not purchased' })); }
    return res.end(JSON.stringify({ markdown: 'reference' }));
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => api.close());
  const child = spawn(process.execPath, ['bin.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, GBRAINX_API_URL: `http://127.0.0.1:${api.address().port}` } });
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
  assert.equal((await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).result.serverInfo.name, 'gbrainx-mcp');
  assert.deepEqual((await rpc('tools/list')).result.tools.map((item) => item.name), ['gbrainx.search', 'gbrainx.buy', 'gbrainx.load']);
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, true);
  assert.equal((await tool('load', { packId: 'pack' })).isError, true);
  assert.equal(body(await tool('search', { query: 'failure' }))[0].score, 0.4);
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, true);
  assert.equal(calls.filter((call) => call.path === '/api/buy').length, 0);
  score = 0.5;
  await tool('search', { query: 'failure' });
  deny = true;
  assert.deepEqual(body(await tool('buy', { packId: 'pack' })), { bought: false, needsApproval: true, reason: 'Session cap exceeded' });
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
  assert.equal(body(await tool('buy', { packId: 'pack' })).needsApproval, true);
  assert.match((await tool('load', { packId: 'pack' })).content[0].text, /<gbrain-reference>\nreference\n<\/gbrain-reference>/);
  assert.equal(new Set(calls.map((call) => call.sessionId)).size, 1);
});
