import { buildImportFiles, type ImportPack } from '../../core/src/index';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createImportZip(pack: ImportPack, purchasedAt: string): Uint8Array {
  const encoder = new TextEncoder();
  const prefix = `packs/${pack.id}/`;
  const seen = new Set<string>();
  const files = buildImportFiles(pack, purchasedAt).map(({ path, markdown }) => {
    if (!path.startsWith(prefix)) throw new Error('Invalid import path');
    const relative = path.slice('packs/'.length);
    const segments = relative.split('/');
    if (segments.length !== 2 || segments[0] !== pack.id || segments.some((part) => !part || part === '.' || part === '..' || part.includes('\\') || Array.from(part).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))) {
      throw new Error('Invalid import path');
    }
    const key = relative.normalize('NFC').toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate import path');
    seen.add(key);
    const name = encoder.encode(relative);
    const content = encoder.encode(markdown);
    if (name.length > 0xffff || content.length > 0xffffffff) throw new Error('Import file is too large for ZIP');
    return { name, content, crc: crc32(content) };
  });
  if (files.length > 0xffff) throw new Error('Too many import files for ZIP');
  let localSize = 0;
  let centralSize = 0;
  for (const file of files) {
    localSize += 30 + file.name.length + file.content.length;
    centralSize += 46 + file.name.length;
  }
  if (localSize > 0xffffffff || centralSize > 0xffffffff || localSize + centralSize + 22 > 0xffffffff) throw new Error('Import is too large for ZIP');
  const zip = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(zip.buffer);
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  let local = 0;
  let central = localSize;
  for (const { name, content, crc } of files) {
    u32(local, 0x04034b50); u16(local + 4, 20); u16(local + 6, 0x800); u16(local + 12, 0x21);
    u32(local + 14, crc); u32(local + 18, content.length); u32(local + 22, content.length); u16(local + 26, name.length);
    zip.set(name, local + 30); zip.set(content, local + 30 + name.length);
    u32(central, 0x02014b50); u16(central + 4, 20); u16(central + 6, 20); u16(central + 8, 0x800); u16(central + 14, 0x21);
    u32(central + 16, crc); u32(central + 20, content.length); u32(central + 24, content.length); u16(central + 28, name.length); u32(central + 42, local);
    zip.set(name, central + 46);
    local += 30 + name.length + content.length;
    central += 46 + name.length;
  }
  u32(central, 0x06054b50); u16(central + 8, files.length); u16(central + 10, files.length);
  u32(central + 12, centralSize); u32(central + 16, localSize);
  return zip;
}
