#!/usr/bin/env node
import { reportStartupError } from '../startup-error.mjs';
if (process.argv[2] === '--help' || process.argv[2] === '-h') {
  console.log('Usage: gbrainx [brain-directory]\n\nStart the local GbrainX app on 127.0.0.1:4747.\nSet GBRAINX_STORE_DIR to choose where the local store is saved.');
} else try {
  await import('../build-core.mjs');
  const { start } = await import('../server.mjs');
  await start({ brainDir: process.argv[2] });
  console.log('GbrainX local is listening on 127.0.0.1:4747');
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
