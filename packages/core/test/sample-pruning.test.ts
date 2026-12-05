/// <reference types="vite/client" />

import { expect, it } from 'vitest';
import { classifyParagraphs, parse } from '../src';

it('requires one paragraph review for the sample brain', () => {
  const files = import.meta.glob<string>('../../../samples/brain/*.md', { eager: true, query: '?raw', import: 'default' });
  const pages = parse(Object.entries(files).map(([name, markdown]) => ({ name, markdown })));
  expect(pages).toHaveLength(8);
  const pending = classifyParagraphs(pages).filter((paragraph) => paragraph.confidence < 0.7);
  expect(pending.map(({ id, reason }) => ({ id, reason }))).toEqual([
    { id: 'oncall-rotation#1', reason: 'Only personal or customer pages link to this page.' },
  ]);
});
