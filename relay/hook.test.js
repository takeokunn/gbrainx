import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { errorSignature, eventsForHook } from './hook.mjs';

const at = '2026-01-01T00:00:00.000Z';
const bash = (response) => ({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: response });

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
    const state = eventsForHook(mount, { count: 2 }, at).state;
    const solved = eventsForHook(bash({ exit_code: 0, stdout: 'done' }), state, at);
    expect(solved.events).toEqual([{ type: 'attempt', n: 3, ok: true, message: 'Command succeeded', at }, { type: 'solved', at }]);
    expect(eventsForHook(bash({ exit_code: 0 }), solved.state, at).events).toEqual([]);
    expect(eventsForHook({ ...mount, tool_response: { isError: true } }, {}, at).state.mounted).toBe(false);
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
      const child = spawn(process.execPath, ['relay/hook.mjs'], { env: {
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
