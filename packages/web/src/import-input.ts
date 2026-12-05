export const IMPORT_MAX_FILE_BYTES = 1024 * 1024;
export const IMPORT_MAX_TOTAL_BYTES = 8 * 1024 * 1024;
export const IMPORT_MAX_FILES = 500;

export type ImportProgress = {
  scanned: number;
  loaded: number;
  bytes: number;
  excludedExtension: number;
  excludedPath: number;
  tooLarge: number;
  unreadable: number;
  overLimit: number;
  duplicate: number;
};
export type ImportFile = { name: string; markdown: string };
export type ImportResult = { files: ImportFile[]; progress: ImportProgress };
type Candidate = { path: string; name: string; getFile: () => Promise<File> };

const emptyProgress = (): ImportProgress => ({ scanned: 0, loaded: 0, bytes: 0, excludedExtension: 0, excludedPath: 0, tooLarge: 0, unreadable: 0, overLimit: 0, duplicate: 0 });
const isExcludedPath = (path: string) => path.split(/[\\/]/).some((part) => part.toLowerCase() === 'transcripts');

async function* selectedFiles(files: Iterable<File>): AsyncGenerator<Candidate> {
  for (const file of files) yield { name: file.name, path: file.webkitRelativePath || file.name, getFile: async () => file };
}

async function* entriesIn(entry: FileSystemEntry, failed: () => void): AsyncGenerator<Candidate> {
  if (entry.isFile) {
    yield { name: entry.name, path: entry.fullPath, getFile: () => new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)) };
    return;
  }
  if (!entry.isDirectory) return;
  let reader: FileSystemDirectoryReader;
  try { reader = (entry as FileSystemDirectoryEntry).createReader(); }
  catch { failed(); return; }
  while (true) {
    let batch: FileSystemEntry[];
    try { batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject)); }
    catch { failed(); return; }
    if (!batch.length) return;
    for (const child of batch) yield* entriesIn(child, failed);
  }
}

async function ingest(candidates: (failed: () => void) => AsyncIterable<Candidate>, onProgress?: (progress: ImportProgress) => void): Promise<ImportResult> {
  const progress = emptyProgress();
  const files: ImportFile[] = [];
  const ids = new Set<string>();
  const report = () => onProgress?.({ ...progress });
  report();
  for await (const candidate of candidates(() => { progress.unreadable++; })) {
    progress.scanned++;
    if (isExcludedPath(candidate.path)) progress.excludedPath++;
    else if (!/\.md$/i.test(candidate.name)) progress.excludedExtension++;
    else if (ids.has(candidate.name.replace(/\.md$/i, ''))) progress.duplicate++;
    else {
      try {
        const file = await candidate.getFile();
        if (file.size > IMPORT_MAX_FILE_BYTES) progress.tooLarge++;
        else if (progress.loaded >= IMPORT_MAX_FILES || progress.bytes + file.size > IMPORT_MAX_TOTAL_BYTES) progress.overLimit++;
        else {
          files.push({ name: candidate.name, markdown: await file.text() });
          ids.add(candidate.name.replace(/\.md$/i, ''));
          progress.loaded++;
          progress.bytes += file.size;
        }
      } catch { progress.unreadable++; }
    }
    if (progress.scanned % 32 === 0) {
      report();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  report();
  return { files, progress: { ...progress } };
}

export function readImportFiles(files: Iterable<File>, onProgress?: (progress: ImportProgress) => void): Promise<ImportResult> {
  return ingest(() => selectedFiles(files), onProgress);
}

export function readImportEntries(entries: Iterable<FileSystemEntry>, onProgress?: (progress: ImportProgress) => void): Promise<ImportResult> {
  return ingest(async function* (failed) { for (const entry of entries) yield* entriesIn(entry, failed); }, onProgress);
}
