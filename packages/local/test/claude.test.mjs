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
    expect(await run(prompt)).toEqual({ ok: false, code });
  });

  it('reports unavailable executables and terminates on timeout', async () => {
    expect(await run('hello', { executable: 'missing-claude-command-for-test' })).toEqual({ ok: false, code: 'unavailable' });
    expect(await run('hang', { timeoutMs: 100 })).toEqual({ ok: false, code: 'timeout' });
    expect(await run('hang-child', { timeoutMs: 300 })).toEqual({ ok: false, code: 'timeout' });
  });

  it('rejects unsupported schemas before starting a subprocess', async () => {
    expect(await run('hello', { schema: { type: 'object', properties: { item: { type: 'string', pattern: '.' } } } })).toEqual({ ok: false, code: 'invalid_schema' });
  });
});
