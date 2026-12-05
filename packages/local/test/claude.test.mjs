import { describe, expect, it } from 'vitest';
import { runClaude } from '../claude.mjs';
import { fileURLToPath } from 'node:url';

const executable = fileURLToPath(new URL('./fake-claude.mjs', import.meta.url));
const schema = { type: 'object', properties: { message: { type: 'string' }, prompt: { type: 'string' } }, required: ['message', 'prompt'], additionalProperties: false };
const run = (prompt, options = {}) => runClaude({ prompt, schema, executable, timeoutMs: 3000, ...options });

describe('Claude subprocess', () => {
  it('passes the prompt on stdin, disables tools and validates structured output', async () => {
    expect(await run('hello', { systemPrompt: 'safe knowledge', model: 'haiku' })).toEqual({ ok: true, value: { message: 'hello', prompt: 'safe knowledge' } });
  });

  it.each([
    ['bad-json', 'invalid_json'], ['missing', 'invalid_output'], ['invalid', 'invalid_output'], ['reported-error', 'invalid_output'],
    ['failure', 'process_failed'], ['overflow', 'output_too_large'],
  ])('returns a failure for %s', async (prompt, code) => {
    expect(await run(prompt)).toMatchObject({ ok: false, code });
  });

  it('reports unavailable executables and terminates on timeout', async () => {
    expect(await run('hello', { executable: 'missing-claude-command-for-test' })).toMatchObject({ ok: false, code: 'unavailable', exitCode: null });
    expect(await run('hang', { timeoutMs: 100 })).toMatchObject({ ok: false, code: 'timeout' });
    expect(await run('hang-child', { timeoutMs: 300 })).toMatchObject({ ok: false, code: 'timeout' });
  });

  it('rejects unsupported schemas before starting a subprocess', async () => {
    expect(await run('hello', { schema: { type: 'object', properties: { item: { type: 'string', pattern: '.' } } } })).toMatchObject({ ok: false, code: 'invalid_schema' });
  });

  it('reports safe diagnostics on both nonzero and JSON-reported failures', async () => {
    expect(await run('diagnostic-test')).toEqual({ ok: false, code: 'process_failed', exitCode: 1, result: 'Not logged in. Please run /login.', stderr: ['Not logged in. Please run /login.', '[REDACTED]', 'Network error.'] });
    expect(await run('reported-error')).toEqual({ ok: false, code: 'invalid_output', exitCode: 0, result: 'Not logged in. Please run /login.', stderr: [] });
  });

  it('does not return the prompt or unknown diagnostic text', async () => {
    const fakeSecret = 'sk_' + 'test_' + 'EXAMPLE123';
    const result = await run(`leak-test ${fakeSecret}`);
    expect(result).toEqual({ ok: false, code: 'process_failed', exitCode: 1, result: '[REDACTED]', stderr: ['[REDACTED]', '[REDACTED]'] });
    expect(JSON.stringify(result)).not.toContain('leak-test');
    expect(JSON.stringify(result)).not.toContain('example confidential text');
    expect(JSON.stringify(result)).not.toContain(fakeSecret);
  });
});
