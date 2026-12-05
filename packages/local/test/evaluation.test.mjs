import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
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
    expect(await evaluateKnowledge({ ...input, packId: 'other' }, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'busy' });
    const contender = spawnSync(process.execPath, ['-e', "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync(process.argv[1]); try { db.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE'); process.exitCode=1; } catch (error) { if (error.errcode !== 5 && error.errcode !== 6) process.exitCode=2; } finally { db.close(); }", join(storeDir, 'evaluation.lock.sqlite')]);
    expect(contender.status).toBe(0);
    release();
    expect(await first).toEqual({ ok: false, code: 'daily_limit' });
  });

  it('recovers a lock after its owner is killed', async () => {
    const storeDir = await directory();
    const lockPath = join(storeDir, 'evaluation.lock');
    const child = spawn(process.execPath, ['-e', `const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(process.argv[1] + '.sqlite'); db.exec('BEGIN IMMEDIATE'); require('fs').writeFileSync(process.argv[1], JSON.stringify({pid: process.pid, createdAt: new Date().toISOString()})); process.stdout.write('ready'); setInterval(() => {}, 1000);`, lockPath]);
    await once(child.stdout, 'data');
    let calls = 0;
    const run = async () => { calls++; return { ok: true, value: { answer: 'firstKey secondKey' } }; };
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toEqual({ ok: false, code: 'busy' });
    expect(calls).toBe(0);
    child.kill('SIGKILL');
    await once(child, 'exit');
    expect(await evaluateKnowledge(input, { storeDir, run, now })).toMatchObject({ ok: true, tooEasy: true });
    expect(calls).toBe(1);
  });

  it('recovers after a process is killed while reclaiming a dead owner', async () => {
    const storeDir = await directory();
    const lockPath = join(storeDir, 'evaluation.lock');
    const dead = spawn(process.execPath, ['-e', 'process.exit(0)']);
    await once(dead, 'exit');
    await writeFile(lockPath, JSON.stringify({ pid: dead.pid, createdAt: new Date().toISOString() }));
    const reclaimer = spawn(process.execPath, ['-e', "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync(process.argv[1]); db.exec('BEGIN IMMEDIATE'); process.stdout.write('ready'); setInterval(() => {}, 1000);", `${lockPath}.sqlite`]);
    await once(reclaimer.stdout, 'data');
    const run = async () => ({ ok: true, value: { answer: 'firstKey secondKey' } });
    expect(await evaluateKnowledge(input, { storeDir, run, now, limit: 1 })).toEqual({ ok: false, code: 'busy' });
    reclaimer.kill('SIGKILL');
    await once(reclaimer, 'exit');
    expect(await evaluateKnowledge(input, { storeDir, run, now, limit: 1 })).toMatchObject({ ok: true, tooEasy: true });
  });

  it('fails closed on incomplete legacy lock directories', async () => {
    const storeDir = await directory();
    await mkdir(join(storeDir, 'evaluation.lock'));
    expect(await evaluateKnowledge(input, { storeDir, now })).toEqual({ ok: false, code: 'busy' });
  });

  it('reports unavailable SQLite without invoking Claude', async () => {
    const storeDir = await directory();
    let calls = 0;
    const run = async () => { calls++; return { ok: true, value: { answer: '' } }; };
    const loadSqlite = async () => { throw new Error('unavailable'); };
    expect(await evaluateKnowledge(input, { storeDir, now, run, loadSqlite })).toEqual({ ok: false, code: 'sqlite_unavailable' });
    expect(calls).toBe(0);
  });

  it('serializes concurrent recovery of a dead owner', async () => {
    const storeDir = await directory();
    const child = spawn(process.execPath, ['-e', 'process.exit(0)']);
    await once(child, 'exit');
    await writeFile(join(storeDir, 'evaluation.lock'), JSON.stringify({ pid: child.pid, createdAt: new Date().toISOString() }));
    let calls = 0;
    const run = async () => { calls++; await new Promise((resolve) => setTimeout(resolve, 50)); return { ok: true, value: { answer: 'firstKey secondKey' } }; };
    const results = await Promise.all(Array.from({ length: 8 }, () => evaluateKnowledge(input, { storeDir, run, now, limit: 1 })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok).every((result) => result.code === 'busy')).toBe(true);
    expect(calls).toBe(1);
  });
});
