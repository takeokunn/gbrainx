import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loadLocal } from './load-local.mjs';

let evaluateKnowledge, loaded;
beforeAll(async () => { loaded = await loadLocal('evaluation.mjs'); ({ evaluateKnowledge } = loaded.module); });
afterAll(async () => { await loaded?.close(); });

const dirs = [];
async function directory() {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-eval-test-'));
  dirs.push(dir);
  return dir;
}
afterEach(async () => { await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))); });
const input = { packId: 'sample', version: 'v1', task: 'A test failed.', keywords: ['firstKey', 'secondKey'], markdown: 'Use firstKey and secondKey.' };
const now = '2026-12-05T12:00:00Z';

describe('knowledge evaluation', () => {
  it('rejects raw secrets and forbidden names before invoking Claude', async () => {
    const storeDir = await directory(); let calls = 0;
    const run = async () => { calls++; return { ok: true, value: { answer: '' } }; };
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    expect(await evaluateKnowledge({ ...input, task: secret }, { storeDir, run, now })).toEqual({ ok: false, code: 'sensitive_input' });
    expect(await evaluateKnowledge({ ...input, markdown: 'PrivateExample' }, { storeDir, run, now, forbiddenTerms: ['PrivateExample'] })).toEqual({ ok: false, code: 'sensitive_input' });
    expect(calls).toBe(0);
  });
  it('runs once per version and reuses the baseline for the same task', async () => {
    const storeDir = await directory();
    const calls = [];
    const run = async (args) => { calls.push(args); return { ok: true, value: { answer: args.systemPrompt ? 'firstKey secondKey' : 'generic answer' } }; };
    const first = await evaluateKnowledge(input, { storeDir, run, now });
    expect(first).toEqual({ ok: true, without: false, with: true, passed: true, cached: false });
    expect(calls).toHaveLength(2);
    expect(calls[0].model).toBe('haiku');
    expect(calls[0].systemPrompt).toBeUndefined();
    expect(calls[1].systemPrompt).toBe(input.markdown);
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toEqual({ ...first, cached: true });
    for (const change of [{ task: 'Another failure.' }, { keywords: ['otherKey', 'secondKey'] }, { markdown: 'Different guidance.' }]) {
      expect(await evaluateKnowledge({ ...input, ...change }, { storeDir, run, now })).toEqual({ ok: false, code: 'version_conflict' });
    }
    expect(calls).toHaveLength(2);
    expect(await evaluateKnowledge({ ...input, version: 'v2' }, { storeDir, run, now })).toEqual(first);
    expect(calls).toHaveLength(3);
    const state = await readFile(join(storeDir, 'evaluation.json'), 'utf8');
    expect(state).not.toContain(input.task);
    expect(state).not.toContain(input.markdown);
  });

  it('returns too easy without running the pack and caches that result', async () => {
    const storeDir = await directory(); let calls = 0;
    const run = async () => { calls++; return { ok: true, value: { answer: 'firstKey secondKey' } }; };
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toEqual({ ok: true, without: true, with: false, passed: false, tooEasy: true, cached: false });
    expect((await evaluateKnowledge(input, { storeDir, run, now })).cached).toBe(true);
    expect(calls).toBe(1);
  });

  it('counts every call, blocks at the daily limit, and reuses the baseline next day', async () => {
    const storeDir = await directory(); let calls = 0;
    const run = async (args) => { calls++; return { ok: true, value: { answer: args.systemPrompt ? 'firstKey secondKey' : 'generic' } }; };
    expect(await evaluateKnowledge(input, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'daily_limit' });
    expect(calls).toBe(1);
    expect(await evaluateKnowledge(input, { storeDir, run, now: '2026-12-06T12:00:00Z', limit: 1 })).toMatchObject({ ok: true, passed: true });
    expect(calls).toBe(2);
  });

  it('counts failures and rejects corrupt state without calling Claude', async () => {
    const storeDir = await directory(); let calls = 0;
    const run = async () => { calls++; return { ok: false, code: 'timeout' }; };
    expect(await evaluateKnowledge(input, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'timeout' });
    expect(await evaluateKnowledge(input, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'daily_limit' });
    await writeFile(join(storeDir, 'evaluation.json'), '{}');
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toEqual({ ok: false, code: 'evaluation_unavailable' });
    expect(calls).toBe(1);
  });

  it('prevents concurrent evaluators from exceeding the limit', async () => {
    const storeDir = await directory(); let release;
    const pending = new Promise((resolve) => { release = resolve; });
    let entered;
    const ready = new Promise((resolve) => { entered = resolve; });
    const run = async () => { entered(); await pending; return { ok: true, value: { answer: 'generic' } }; };
    const first = evaluateKnowledge(input, { storeDir, run, now, limit: 1 });
    await ready;
    expect(await evaluateKnowledge({ ...input, packId: 'other' }, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'busy', recovery: { action: 'stop_all_gbrainx_processes_then_remove_empty_lock_directory', path: join(storeDir, 'evaluation.lock') } });
    release();
    expect(await first).toEqual({ ok: false, code: 'daily_limit' });
  });

  it('provides manual recovery for an abandoned lock without deleting it automatically', async () => {
    const storeDir = await directory();
    const lockPath = join(storeDir, 'evaluation.lock');
    await mkdir(lockPath);
    let calls = 0;
    const run = async () => { calls++; return { ok: true, value: { answer: 'firstKey secondKey' } }; };
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toEqual({ ok: false, code: 'busy', recovery: { action: 'stop_all_gbrainx_processes_then_remove_empty_lock_directory', path: lockPath } });
    expect(calls).toBe(0);
    await rmdir(lockPath);
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toMatchObject({ ok: true, tooEasy: true });
    expect(calls).toBe(1);
  });
});
