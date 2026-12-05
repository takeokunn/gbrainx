import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, readFile, symlink, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { errorSignature, eventsForHook as makeEvents } from './hook.mjs';
import { scrub } from '../mcp/scrub.mjs';

const at = '2026-01-01T00:00:00.000Z';
const eventsForHook = (input, previous, time) => makeEvents(input, previous, time, scrub);
const bash = (response) => response.exit_code || response.stderr?.startsWith('Exit code')
  ? { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: response.stderr || response.stdout }
  : { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: response };

describe('session relay', () => {
  it('selects a diagnostic line and emits a loop on the second consecutive failure', () => {
    const input = bash({ exit_code: 1, stderr: 'building\nld: cannot find -lssl\ncollect2: error' });
    const first = eventsForHook(input, {}, at);
    expect(first.events).toEqual([{ type: 'attempt', n: 1, ok: false, message: 'ld: cannot find -lssl', at }]);
    const second = eventsForHook(input, first.state, at);
    expect(second.events).toEqual([{ type: 'attempt', n: 2, ok: false, message: 'ld: cannot find -lssl', at }, { type: 'loop', at }]);
    expect(errorSignature('Exit code 1\nplain failure')).toBe('plain failure');
  });

  it('recognizes the exit-code output marker and resets consecutive failures on success', () => {
    const failure = bash({ stdout: '', stderr: 'Exit code 1\nld: cannot find -lssl' });
    const first = eventsForHook(failure, {}, at);
    const success = eventsForHook(bash({ stdout: 'ok', stderr: '' }), first.state, at);
    expect(success.events).toEqual([]);
    expect(eventsForHook(failure, success.state, at).events).toHaveLength(1);
  });

  it('reports success only after a successful mount and only once', () => {
    const mount = { hook_event_name: 'PostToolUse', tool_name: 'mcp__gbrainx__mount', tool_response: { content: [] } };
    const failure = bash({ exit_code: 1, stderr: 'error: failure' });
    const first = eventsForHook(failure, {}, at);
    const second = eventsForHook(failure, first.state, at);
    const state = eventsForHook(mount, second.state, at).state;
    const solved = eventsForHook(bash({ exit_code: 0, stdout: 'done' }), state, at);
    expect(solved.events).toEqual([{ type: 'attempt', n: 3, ok: true, message: 'Command succeeded', at }, { type: 'solved', at }]);
    expect(eventsForHook(bash({ exit_code: 0 }), solved.state, at).events).toEqual([]);
    expect(eventsForHook({ ...mount, tool_response: { isError: true } }, {}, at).state.mounted).toBe(false);
  });

  it('does not solve after a mount without a successful response', () => {
    const mount = { hook_event_name: 'PostToolUse', tool_name: 'mcp__gbrainx__mount' };
    for (const response of [undefined, null, {}, { content: [], isError: true }]) {
      const state = eventsForHook({ ...mount, tool_response: response }, { count: 2 }, at).state;
      expect(state.mounted).toBe(false);
      expect(eventsForHook(bash({ exit_code: 0 }), state, at).events).toEqual([]);
    }
  });

  it('redacts oversized UTF-8 diagnostics without calling the scrubber', () => {
    const failure = (error) => ({ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error });
    const spy = vi.fn(scrub);
    const boundary = makeEvents(failure('a'.repeat(8192)), {}, at, spy);
    expect(spy).toHaveBeenCalledOnce();
    expect(boundary.events[0].message).not.toBe('[REDACTED]');
    spy.mockClear();
    const oversized = makeEvents(failure('あ'.repeat(2731)), {}, at, spy);
    expect(spy).not.toHaveBeenCalled();
    expect(oversized.events[0].message).toBe('[REDACTED]');
  });

  it('does not count unreported successful commands as attempts', () => {
    const first = eventsForHook(bash({ exit_code: 0 }), {}, at);
    const second = eventsForHook(bash({ exit_code: 0 }), first.state, at);
    const failure = eventsForHook(bash({ exit_code: 1, stderr: 'error: failure' }), second.state, at);
    expect(failure.events).toMatchObject([{ type: 'attempt', n: 1, ok: false }]);
  });

  it('scrubs diagnostic text before sending or storing state', () => {
    const values = ['AKIA' + 'IOSFODNN7EXAMPLE', 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', 'build-01' + '.corp'];
    const result = eventsForHook({ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: `Exit code 1\nerror ${values.join(' ')}` }, {}, at);
    for (const value of values) expect(JSON.stringify(result)).not.toContain(value);
    expect(result.events[0].message).toContain('[REDACTED_AWS_KEY]');
  });

  it('runs through a symlink', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
    try {
      const link = join(dir, 'hook.mjs');
      await symlink(resolve('relay/hook.mjs'), link);
      const result = spawnSync(process.execPath, [link], { input: '{}', encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('gbrainx relay: event delivery failed\n');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('reports a missing scrubber without breaking the hook', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
    try {
      const hook = join(dir, 'hook.mjs');
      await copyFile(resolve('relay/hook.mjs'), hook);
      const result = spawnSync(process.execPath, [hook], { input: '{}', encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('gbrainx relay: event delivery failed\n');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('refuses a symlink at the state path without changing its target', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
    try {
      const session = randomUUID();
      const target = join(dir, 'target');
      const key = createHash('sha256').update(session).digest('hex');
      await writeFile(target, 'untouched');
      await symlink(target, join(dir, `gbrainx-relay-${key}.json`));
      const result = spawnSync(process.execPath, ['relay/hook.mjs'], {
        input: JSON.stringify({ ...bash({ exit_code: 1, stderr: 'error: failure' }), session_id: session }),
        env: { ...process.env, TMPDIR: dir, GBRAINX_SESSION_ID: '' }, encoding: 'utf8', timeout: 5000,
      });
      expect(result.stderr).toBe('gbrainx relay: event delivery failed\n');
      expect(await readFile(target, 'utf8')).toBe('untouched');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('serializes concurrent updates to the same session', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
    const received = [];
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => { received.push(JSON.parse(body)); response.writeHead(200).end('{}'); });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const session = randomUUID();
      const env = { ...process.env, TMPDIR: dir, GBRAINX_SESSION_ID: session, GBRAINX_API_URL: `http://127.0.0.1:${server.address().port}` };
      const run = () => new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['relay/hook.mjs'], { env });
        child.on('error', reject);
        child.on('close', resolve);
        child.stdin.end(JSON.stringify(bash({ exit_code: 1, stderr: 'error: failure' })));
      });
      expect(await Promise.all([run(), run()])).toEqual([0, 0]);
      expect(received.filter((event) => event.type === 'attempt').map((event) => event.n)).toEqual([1, 2]);
      expect(received.filter((event) => event.type === 'loop')).toHaveLength(1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('exits zero with a single diagnostic when delivery fails', () => {
    const result = spawnSync(process.execPath, ['relay/hook.mjs'], {
      input: JSON.stringify({ ...bash({ exit_code: 1, stderr: 'error: failure' }), session_id: randomUUID() }),
      env: { ...process.env, GBRAINX_SESSION_ID: '', GBRAINX_API_URL: 'http://127.0.0.1:1' }, encoding: 'utf8', timeout: 5000,
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('gbrainx relay: event delivery failed\n');
  });

  it('posts the event to the selected session', async () => {
    let received;
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        received = { path: request.url, event: JSON.parse(body) };
        response.writeHead(200).end('{}');
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const session = randomUUID();
      const child = spawn(process.execPath, [resolve('relay/hook.mjs')], { cwd: tmpdir(), env: {
        ...process.env, GBRAINX_SESSION_ID: session, GBRAINX_API_URL: `http://127.0.0.1:${server.address().port}`,
      } });
      child.stdin.end(JSON.stringify({ ...bash({ exit_code: 1, stderr: 'ld: cannot find -lssl' }), session_id: 'ignored' }));
      const status = await new Promise((resolve) => child.on('close', resolve));
      expect(status).toBe(0);
      expect(received.path).toBe(`/api/sessions/${session}/events`);
      expect(received.event).toMatchObject({ type: 'attempt', n: 1, ok: false, message: 'ld: cannot find -lssl' });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
