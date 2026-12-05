#!/usr/bin/env node
import { reportStartupError } from '../startup-error.mjs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function sourceIsNewer(directory, builtAt) {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (await sourceIsNewer(path, builtAt)) return true;
    } else if ((await stat(path)).mtimeMs > builtAt) return true;
  }
  return false;
}
if (process.argv[2] === '--help' || process.argv[2] === '-h') {
  console.log('Usage: npx @takeokunn/gbrainx [brain-directory]\n\nStart the local GbrainX app on 127.0.0.1:4747.\nSet GBRAINX_STORE_DIR to choose where the local store is saved.');
} else try {
  let builtAt;
  try { builtAt = (await stat(new URL('../dist/core.mjs', import.meta.url))).mtimeMs; }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const source = fileURLToPath(new URL('../../core/src/', import.meta.url));
  if (builtAt === undefined || await sourceIsNewer(source, builtAt)) await import('../build-core.mjs');
  const { run } = await import('../cli.mjs');
  await run(process.argv.slice(2));
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
