import { describe, expect, it } from 'vitest';
import { buildImportFiles, findImportConflicts } from '../src/import-files';

const pack = {
  id: 'guide', version: 'v1', summary: 'A summary.',
  pages: [{ id: 'first', markdown: '# First\n\nSee [[second]].' }, { id: 'second', markdown: 'Details.' }],
};

describe('import files', () => {
  it('creates an index and original pages with provenance', () => {
    const files = buildImportFiles(pack, '2026-01-01');
    expect(files.map(({ path }) => path)).toEqual(['packs/guide/index.md', 'packs/guide/first.md', 'packs/guide/second.md']);
    for (const file of files) {
      expect(file.markdown).toContain('source: gbrainx\npack: "guide"\nversion: "v1"\nlicense: personal-use\npurchasedAt: "2026-01-01"');
    }
    expect(files[0].markdown).toContain('A summary.\n\n- [[first]]\n- [[second]]');
    expect(files[1].markdown).toContain('# First\n\nSee [[second]].');
  });

  it('rejects unsafe paths and ambiguous duplicate names', () => {
    for (const id of ['../outside', 'x/y', 'x\\y', '..', 'index', 'INDEX', 'con', 'line\nbreak']) {
      expect(() => buildImportFiles({ ...pack, pages: [{ id, markdown: '' }] }, 'date'), id).toThrow();
    }
    expect(() => buildImportFiles({ ...pack, id: '../outside' }, 'date')).toThrow();
    expect(() => buildImportFiles({ ...pack, pages: [{ id: 'Name', markdown: '' }, { id: 'name', markdown: '' }] }, 'date')).toThrow();
  });

  it('returns only the destination paths that already exist', () => {
    const files = buildImportFiles(pack, 'date');
    expect(findImportConflicts(files, ['./packs/guide/first.md', 'PACKS\\GUIDE\\SECOND.MD', 'other.md']))
      .toEqual(['packs/guide/first.md', 'packs/guide/second.md']);
  });

  it('rejects unredacted secrets in imported content', () => {
    const secret = 'sk_' + 'test_' + 'EXAMPLE1';
    expect(() => buildImportFiles({ ...pack, summary: secret }, 'date')).toThrow('Sensitive data');
    expect(() => buildImportFiles({ ...pack, pages: [{ id: 'page', markdown: secret }] }, 'date')).toThrow('Sensitive data');
  });

  it('quotes metadata without allowing another frontmatter entry', () => {
    const [index] = buildImportFiles({ ...pack, version: 'v1\nsource: other' }, 'date\nkey: value');
    expect(index.markdown).toContain('version: "v1\\nsource: other"');
    expect(index.markdown).toContain('purchasedAt: "date\\nkey: value"');
  });
});
