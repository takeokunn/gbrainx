export type ImportFile = { path: string; markdown: string };
export type ImportPack = { id: string; version: string; summary: string; pages: { id: string; markdown: string }[] };

function safeSegment(value: string): boolean {
  return typeof value === 'string' && value.length > 0 && value !== '.' && value !== '..'
    && !Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 || '<>:"/\\|?*[]'.includes(char))
    && !/[. ]$/.test(value) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value);
}

function pathKey(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').normalize('NFC').toLowerCase();
}

export function buildImportFiles(pack: ImportPack, purchasedAt: string): ImportFile[] {
  if (!safeSegment(pack.id) || typeof pack.version !== 'string' || typeof pack.summary !== 'string'
    || typeof purchasedAt !== 'string' || !Array.isArray(pack.pages)) throw new Error('Invalid import pack');
  if (rescan(pack.summary) || pack.pages.some((page) => page && typeof page.markdown === 'string' && rescan(page.markdown))) {
    throw new Error('Sensitive data in import pack');
  }
  const prefix = `packs/${pack.id}`;
  const paths = new Set([pathKey(`${prefix}/index.md`)]);
  const header = `---\nsource: gbrainx\npack: ${JSON.stringify(pack.id)}\nversion: ${JSON.stringify(pack.version)}\nlicense: personal-use\npurchasedAt: ${JSON.stringify(purchasedAt)}\n---\n\n`;
  const pages = pack.pages.map((page) => {
    if (!page || !safeSegment(page.id) || typeof page.markdown !== 'string') throw new Error('Invalid import page');
    const path = `${prefix}/${page.id}.md`;
    const key = pathKey(path);
    if (paths.has(key)) throw new Error('Duplicate import path');
    paths.add(key);
    return { path, markdown: header + page.markdown };
  });
  const links = pack.pages.map(({ id }) => `- [[${id}]]`).join('\n');
  return [{ path: `${prefix}/index.md`, markdown: header + pack.summary + (links ? `\n\n${links}` : '') + '\n' }, ...pages];
}

export function findImportConflicts(files: ImportFile[], existingPaths: string[]): string[] {
  const existing = new Set(existingPaths.map(pathKey));
  return files.filter(({ path }) => existing.has(pathKey(path))).map(({ path }) => path);
}
import { rescan } from './scrub';

