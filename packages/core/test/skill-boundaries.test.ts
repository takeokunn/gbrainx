import { expect, it } from 'vitest';
import { createInitialStore, createSkillMarkdown, createSkillZip } from '../src';

it('limits long descriptions and excludes signatures after the second', () => {
  const pack = {
    ...createInitialStore().packs[0],
    errorSignatures: ['a'.repeat(1200), 'second', 'third signature'],
  };
  const markdown = createSkillMarkdown(pack);
  const description = markdown.match(/^description:\s*["']?(.*?)["']?$/m)?.[1];
  expect(description).toBeDefined();
  expect(description!.startsWith('payments の専門知識。')).toBe(true);
  expect(description!.length).toBeLessThanOrEqual(1000);
  expect(description).not.toContain('third signature');
});

it('records the content CRC in both ZIP headers', () => {
  const bytes = createSkillZip(createInitialStore().packs[0]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
  const size = view.getUint32(18, true);
  let crc = 0xffffffff;
  for (const byte of bytes.slice(start, start + size)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  expect(view.getUint32(14, true)).toBe(crc);
  expect(view.getUint32(start + size + 16, true)).toBe(crc);
});
