import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildImportFiles } from '../../core/src/index';
import { createImportZip } from '../src/import-zip';

const purchasedAt = '2026-01-01T00:00:00.000Z';
const pack = {
  id: 'checkout', version: 'v1', summary: 'Payment notes',
  pages: [
    { id: 'retry', markdown: '# Retry\nSee [[webhook]].' },
    { id: 'webhook', markdown: '# Webhook\nCheck event ID.' },
  ],
};

describe('createImportZip', () => {
  it('extracts every core import file under the pack directory with intact content', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gbrainx-import-'));
    try {
      const archive = join(dir, 'import.zip');
      const destination = join(dir, 'output');
      writeFileSync(archive, createImportZip(pack, purchasedAt));
      execFileSync('unzip', ['-t', archive]);
      execFileSync('unzip', ['-q', archive, '-d', destination]);
      const paths = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
      const expected = buildImportFiles(pack, purchasedAt);
      expect(paths).toEqual(expected.map(({ path }) => path.slice('packs/'.length)));
      for (const file of expected) {
        expect(readFileSync(join(destination, file.path.slice('packs/'.length)), 'utf8')).toBe(file.markdown);
      }
      const index = readFileSync(join(destination, 'checkout', 'index.md'), 'utf8');
      expect(index).toContain('source: gbrainx');
      expect(index).toContain('license: personal-use');
      expect(index).toContain('[[retry]]');
      expect(readFileSync(join(destination, 'checkout', 'retry.md'), 'utf8')).toContain('[[webhook]]');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects traversal and colliding page paths', () => {
    expect(() => createImportZip({ ...pack, id: '../checkout' }, purchasedAt)).toThrow();
    expect(() => createImportZip({ ...pack, pages: [{ id: '../escape', markdown: 'text' }] }, purchasedAt)).toThrow();
    expect(() => createImportZip({ ...pack, pages: [{ id: 'index', markdown: 'text' }] }, purchasedAt)).toThrow();
  });
});
