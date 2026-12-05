#!/usr/bin/env node
import { reportStartupError } from '../startup-error.mjs';
import { access } from 'node:fs/promises';
if (process.argv[2] === '--help' || process.argv[2] === '-h') {
  console.log('Usage: gbrainx [brain-directory]\n\nStart the local GbrainX app on 127.0.0.1:4747.\nSet GBRAINX_STORE_DIR to choose where the local store is saved.');
} else try {
  try { await access(new URL('../dist/core.mjs', import.meta.url)); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await import('../build-core.mjs');
  }
  const { run } = await import('../cli.mjs');
  await run(process.argv.slice(2));
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
