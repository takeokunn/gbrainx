#!/usr/bin/env node
import { run } from './cli.mjs';
import { reportStartupError } from './startup-error.mjs';

if (process.argv[2] === '--help' || process.argv[2] === '-h') {
  console.log('Usage: npx @takeokunn/gbrainx [brain-directory]\n       npx @takeokunn/gbrainx import <packId> [--to <dir>] [--force]\n       npx @takeokunn/gbrainx cache clear\n\nStart the local GbrainX app on 127.0.0.1:4747.\nSet GBRAINX_STORE_DIR to choose where the local store is saved.');
} else try {
  await run(process.argv.slice(2));
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
