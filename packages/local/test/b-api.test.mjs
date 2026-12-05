import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInitialStore, parse } from '../../core/src/index.ts';
import { loadLocal } from './load-local.mjs';

let start, loaded;
beforeAll(async () => { loaded = await loadLocal('server.mjs'); ({ start } = loaded.module); });
afterAll(async () => { await loaded?.close(); });

const instances = [];
afterEach(async () => {
  for (const { server, dir } of instances.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
async function fixture(run, spoof = false) {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-b-api-'));
  const server = await start({ storeDir: dir, port: 0, claudeRun: run });
  instances.push({ server, dir });
  const base = `http://127.0.0.1:${server.address().port}`;
  const store = createInitialStore();
  store.brain.pages = parse([{ name: 'standup.md', markdown: 'standup SecretLabel' }, { name: 'guide.md', markdown: '## Fix\nUse retry.' }]);
  if (spoof) Object.assign(store.brain.pages[0], { class: 'expertise', keep: true });
  const saved = await fetch(`${base}/api/store`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(store) });
  expect(saved.status).toBe(200);
  return base;
}
const post = (base, route, data, headers = {}) => fetch(`${base}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });

describe('local Claude API', () => {
  it('scrubs pattern secrets and the excluded-page dictionary before the attacker call', async () => {
    const run = vi.fn(async () => ({ ok: true, value: { candidates: ['ExamplePerson'] } }));
    const base = await fixture(run);
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    const response = await post(base, '/api/claude/scrub', { markdown: `SecretLabel ${secret} ExamplePerson`, forbiddenTerms: [] });
    const result = await response.json();
    expect(result.ok).toBe(true);
    expect(result.markdown).toContain('[REDACTED_CLAUDE_1]');
    expect(run.mock.calls[0][0].prompt).not.toContain(secret);
    expect(run.mock.calls[0][0].prompt).not.toContain('SecretLabel');
    expect(result.fallback.markdown).not.toContain(secret);
  });

  it('reclassifies stored paragraphs and excludes private pages from calls', async () => {
    const run = vi.fn(async () => ({ ok: true, value: { paragraphs: [{ id: 'guide#1', class: 'expertise', confidence: 0.9, reason: 'General guidance.', externalMeaningful: true }] } }));
    const base = await fixture(run);
    const privateResponse = await post(base, '/api/claude/classify', { pageId: 'standup' });
    expect((await privateResponse.json()).ok).toBe(true);
    expect(run).not.toHaveBeenCalled();
    const response = await post(base, '/api/claude/classify', { pageId: 'guide' });
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.paragraphs[0]).toMatchObject({ id: 'guide#1', externalMeaningful: true });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('refuses excluded or unknown source paragraphs and checks generated text', async () => {
    const run = vi.fn(async () => ({ ok: true, value: { symptom: [{ text: 'SecretLabel failed', sourceId: 'guide#1' }], cause: [], fix: [], avoid: [], verify: [], errorSignatures: [] } }));
    const base = await fixture(run);
    const forbidden = await post(base, '/api/claude/distill', { paragraphIds: ['standup#1'] });
    expect(await forbidden.json()).toMatchObject({ ok: false, code: 'needs_review' });
    expect(run).not.toHaveBeenCalled();
    const response = await post(base, '/api/claude/distill', { paragraphIds: ['guide#1'] });
    expect(await response.json()).toMatchObject({ ok: true, fields: { symptom: [{ text: '<your-app> failed', sourceId: 'guide#1' }] } });
  });

  it('rejects sensitive evaluation input and malformed or foreign requests before Claude', async () => {
    const run = vi.fn();
    const base = await fixture(run);
    const input = { packId: 'guide', version: 'v1', task: 'SecretLabel failed', markdown: 'safe notes', keywords: ['retry', 'event'] };
    expect(await (await post(base, '/api/claude/evaluate', input)).json()).toMatchObject({ ok: false, code: 'sensitive_input' });
    expect((await post(base, '/api/claude/evaluate', { ...input, extra: true })).status).toBe(400);
    expect((await post(base, '/api/claude/scrub', { markdown: 'safe', forbiddenTerms: [] }, { Origin: 'https://bad.example' })).status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });

  it('derives the excluded dictionary from content despite a forged stored class', async () => {
    const run = vi.fn(async () => ({ ok: true, value: { candidates: [] } }));
    const base = await fixture(run, true);
    const scrubbed = await post(base, '/api/claude/scrub', { markdown: 'SecretLabel request', forbiddenTerms: [] });
    expect((await scrubbed.json()).ok).toBe(true);
    expect(run.mock.calls[0][0].prompt).not.toContain('SecretLabel');
    const before = run.mock.calls.length;
    const input = { packId: 'guide', version: 'v1', task: 'SecretLabel failed', markdown: 'safe notes', keywords: ['retry', 'event'] };
    expect(await (await post(base, '/api/claude/evaluate', input)).json()).toMatchObject({ ok: false, code: 'sensitive_input' });
    expect(run.mock.calls).toHaveLength(before);
    const response = await post(base, '/api/claude/classify', { pageId: 'standup' });
    expect((await response.json()).ok).toBe(true);
    expect(run.mock.calls).toHaveLength(before);
  });
});
