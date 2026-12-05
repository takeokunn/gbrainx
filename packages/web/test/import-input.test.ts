import { describe, expect, it, vi } from 'vitest';
import { IMPORT_MAX_FILE_BYTES, IMPORT_MAX_FILES, IMPORT_MAX_TOTAL_BYTES, readImportEntries, readImportFiles } from '../src/import-input';

function file(name: string, size: number, text: () => Promise<string>, webkitRelativePath = name): File {
  return { name, size, text, webkitRelativePath } as File;
}

describe('folder import', () => {
  it('filters entries before reading content, reads serially and reports failures', async () => {
    let active = 0;
    const read = vi.fn(async () => { active++; expect(active).toBe(1); await Promise.resolve(); active--; return '# Example'; });
    const forbidden = vi.fn(async () => { throw new Error('must not read'); });
    const progress: number[] = [];
    const result = await readImportFiles([
      file('one.md', 12, read),
      file('blob.bin', 50 * 1024 * 1024, forbidden),
      file('large.md', IMPORT_MAX_FILE_BYTES + 1, forbidden),
      file('log.md', 12, forbidden, 'brain/transcripts/log.md'),
      file('broken.md', 12, async () => { throw new Error('unreadable'); }),
      file('two.MD', 12, read),
    ], (value) => progress.push(value.scanned));
    expect(result.files.map(({ name }) => name)).toEqual(['one.md', 'two.MD']);
    expect(result.progress).toEqual({ scanned: 6, loaded: 2, bytes: 24, excludedExtension: 1, excludedPath: 1, tooLarge: 1, unreadable: 1, overLimit: 0, duplicate: 0 });
    expect(forbidden).not.toHaveBeenCalled();
    expect(progress).toEqual([0, 6]);
  });

  it('keeps within the file and byte limits while continuing to count skipped files', async () => {
    const read = vi.fn(async () => 'x');
    const many = Array.from({ length: IMPORT_MAX_FILES + 3 }, (_, i) => file(`${i}.md`, 1, read));
    const result = await readImportFiles(many);
    expect(result.files).toHaveLength(IMPORT_MAX_FILES);
    expect(result.progress.overLimit).toBe(3);
    expect(read).toHaveBeenCalledTimes(IMPORT_MAX_FILES);
    const bytes = await readImportFiles(Array.from({ length: 10 }, (_, i) => file(`${i}.md`, IMPORT_MAX_TOTAL_BYTES / 8, read)));
    expect(bytes.progress.loaded).toBe(8);
    expect(bytes.progress.overLimit).toBe(2);
  });

  it('does not request a File for excluded drag-and-drop entries', async () => {
    const forbidden = vi.fn();
    const input = file('note.md', 1, async () => 'x');
    const good = { name: 'note.md', fullPath: '/brain/content/note.md', isFile: true, isDirectory: false, file: (resolve: (file: File) => void) => resolve(input) };
    const skipped = { name: 'db.bin', fullPath: '/brain/db.bin', isFile: true, isDirectory: false, file: forbidden };
    let calls = 0;
    const root = { isFile: false, isDirectory: true, createReader: () => ({ readEntries: (resolve: (entries: unknown[]) => void) => resolve(calls++ ? [] : [good, skipped]) }) } as unknown as FileSystemEntry;
    const result = await readImportEntries([root]);
    expect(result.progress.loaded).toBe(1);
    expect(result.progress.excludedExtension).toBe(1);
    expect(forbidden).not.toHaveBeenCalled();
  });

  it('counts a directory that cannot be opened and continues with other entries', async () => {
    const denied = { isFile: false, isDirectory: true, createReader: () => { throw new Error('denied'); } } as unknown as FileSystemEntry;
    const input = file('safe.md', 1, async () => 'x');
    const good = { name: 'safe.md', fullPath: '/safe.md', isFile: true, isDirectory: false, file: (resolve: (file: File) => void) => resolve(input) } as unknown as FileSystemEntry;
    const result = await readImportEntries([denied, good]);
    expect(result.files.map(({ name }) => name)).toEqual(['safe.md']);
    expect(result.progress.unreadable).toBe(1);
  });

  it('reports duplicate page IDs from different directories without reading the second file', async () => {
    const read = vi.fn(async () => '# First');
    const forbidden = vi.fn(async () => { throw new Error('must not read'); });
    const result = await readImportFiles([
      file('same.md', 7, read, 'brain/one/same.md'),
      file('same.MD', 7, forbidden, 'brain/two/same.MD'),
    ]);
    expect(result.files).toHaveLength(1);
    expect(result.progress.duplicate).toBe(1);
    expect(forbidden).not.toHaveBeenCalled();
  });
});
