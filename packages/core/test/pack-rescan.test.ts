import { expect, it, vi } from 'vitest';

vi.mock('../src/scrub', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/scrub')>();
  return {
    ...original,
    scrubDetailed: (input: string) => {
      const result = original.scrubDetailed(input);
      return input.includes('## Sources') ? { ...result, remaining: 1 } : result;
    },
  };
});

import { createPack } from '../src';

it('refuses to create a pack when the rescan finds sensitive data', () => {
  expect(() => createPack(
    [{ id: 'guide', title: 'Guide', markdown: 'Guidance', links: [], class: 'expertise', keep: true }],
    { title: 'Guide', version: 'v1', domain: 'demo', errorSignatures: ['failure'], eval: { without: 'fail', with: 'pass', recorded: true }, createdAt: '2026-01-01' },
  )).toThrow('Sensitive data remains after scrubbing');
});
