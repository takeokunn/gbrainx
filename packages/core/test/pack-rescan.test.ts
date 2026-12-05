import { expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ forceRemaining: false }));
vi.mock('../src/scrub', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/scrub')>();
  return {
    ...original,
    scrubDetailed: (input: string) => {
      const result = original.scrubDetailed(input);
      return state.forceRemaining && input.includes('## Sources') ? { ...result, remaining: 1 } : result;
    },
  };
});

import { createPack, distill, parse } from '../src';

it('refuses to create a pack when the rescan finds sensitive data', () => {
  const headings = ['symptom', 'cause', 'fix', 'avoid', 'verify'];
  const pages = parse([
    { name: 'guide.md', markdown: 'See [[companion]].\n\n' + headings.map((heading) => `## ${heading}\nReview the process.`).join('\n\n') },
    { name: 'companion.md', markdown: 'See [[guide]].' },
  ]);
  const errorSignatures = ['failure', 'retry issue', 'request error'];
  const input = { title: 'Guide', version: 'v1', domain: 'demo', errorSignatures, eval: { without: 'fail', with: 'pass', recorded: true as const }, createdAt: '2026-01-01', staticEvaluation: { distilled: { ...distill(pages), errorSignatures }, testNames: ['isolated evaluation case'], testCode: [], keywords: ['## symptom', '## cause'] } };
  expect(() => createPack(pages, input)).not.toThrow();
  state.forceRemaining = true;
  try {
    expect(() => createPack(pages, input)).toThrow('Sensitive data remains after scrubbing');
  } finally {
    state.forceRemaining = false;
  }
});
