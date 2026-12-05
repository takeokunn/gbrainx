import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLocal } from './load-local.mjs';

let attackScrub, classifyWithClaude, distillWithClaude, loaded;
beforeAll(async () => {
  loaded = await loadLocal('gates.mjs');
  ({ attackScrub, classifyWithClaude, distillWithClaude } = loaded.module);
});
afterAll(async () => { await loaded?.close(); });

describe('Claude gates', () => {
  it('redacts exact findings consistently and preserves existing redactions', async () => {
    const runClaude = vi.fn().mockResolvedValue({ ok: true, value: { candidates: ['ExampleTeam', 'missing', 'ExampleTeam', 'REDACTED'] } });
    const result = await attackScrub('ExampleTeam saw ExampleTeam [REDACTED_HOST_1]', { runClaude });
    expect(result).toEqual({ ok: true, markdown: '[REDACTED_CLAUDE_1] saw [REDACTED_CLAUDE_1] [REDACTED_HOST_1]', changes: [
      { before: 'ExampleTeam', after: '[REDACTED_CLAUDE_1]' }, { before: 'ExampleTeam', after: '[REDACTED_CLAUDE_1]' },
    ] });
    expect(runClaude).toHaveBeenCalledTimes(1);
  });

  it('returns a failure for a failed or malformed attacker response', async () => {
    expect(await attackScrub('safe', { runClaude: async () => ({ ok: false, code: 'timeout' }) })).toEqual({ ok: false, code: 'timeout' });
    expect(await attackScrub('safe', { runClaude: async () => ({ ok: true, value: { candidates: [null] } }) })).toEqual({ ok: false, code: 'invalid_response' });
  });

  it('only keeps citations to retained paragraphs and redacts forbidden terms', async () => {
    const paragraphs = [{ id: 'a#1', markdown: 'A', keep: true, class: 'expertise' }, { id: 'a#2', markdown: 'B', keep: false, class: 'personal' }];
    const value = { symptom: [{ text: 'ExampleProject failed.', sourceId: 'a#1' }, { text: 'invented', sourceId: 'a#2' }, { text: 'unknown', sourceId: 'missing' }], cause: [], fix: [], avoid: [], verify: [], errorSignatures: ['retry 123 /tmp/log', 'timeout error'] };
    const result = await distillWithClaude(paragraphs, { forbiddenTerms: ['ExampleProject'], runClaude: async () => ({ ok: true, value }) });
    expect(result.ok).toBe(true);
    expect(result.fields.symptom).toEqual([{ text: '<your-app> failed.', sourceId: 'a#1' }]);
    expect(result.errorSignatures).toEqual(['retry', 'timeout error']);
  });

  it('uses the stricter rule and model classifications, requires review at low confidence', async () => {
    const paragraphs = [{ id: 'a#1', markdown: 'A', class: 'expertise', confidence: 0.95, keep: true, confirmed: true }, { id: 'a#2', markdown: 'B', class: 'secret', confidence: 0.95, keep: false, confirmed: false }];
    const runClaude = vi.fn().mockResolvedValue({ ok: true, value: { paragraphs: [
      { id: 'a#1', class: 'personal', confidence: 0.6, reason: 'Context is private.', externalMeaningful: false },
    ] } });
    const result = await classifyWithClaude({ id: 'a' }, paragraphs, { runClaude });
    expect(runClaude).toHaveBeenCalledTimes(1);
    expect(result.paragraphs[0]).toMatchObject({ class: 'personal', confidence: 0.6, keep: false, confirmed: false, externalMeaningful: false });
    expect(result.paragraphs[1]).toMatchObject({ class: 'secret', keep: false });
    expect(runClaude.mock.calls[0][0].prompt).not.toContain('a#2');
  });

  it('does not send raw secrets from direct calls', async () => {
    const runClaude = vi.fn();
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    expect(await attackScrub(secret, { runClaude })).toEqual({ ok: false, code: 'sensitive_input' });
    const paragraphs = [{ id: 'p#1', markdown: secret, class: 'expertise', confidence: 0.9, keep: true }];
    expect(await distillWithClaude(paragraphs, { runClaude })).toEqual({ ok: false, code: 'sensitive_input' });
    expect(await classifyWithClaude({ id: 'p' }, paragraphs, { runClaude })).toEqual({ ok: false, code: 'sensitive_input' });
    expect(runClaude).not.toHaveBeenCalled();
  });

  it('rejects duplicate or missing classification ids', async () => {
    const paragraphs = [{ id: 'a#1', markdown: 'A', class: 'expertise', confidence: 0.9 }, { id: 'a#2', markdown: 'B', class: 'expertise', confidence: 0.9 }];
    const entry = { id: 'a#1', class: 'expertise', confidence: 1, reason: 'General.', externalMeaningful: true };
    expect(await classifyWithClaude({ id: 'a' }, paragraphs, { runClaude: async () => ({ ok: true, value: { paragraphs: [entry, entry] } }) })).toEqual({ ok: false, code: 'invalid_response' });
  });
});
