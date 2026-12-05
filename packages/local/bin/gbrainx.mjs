#!/usr/bin/env node
import { reportStartupError } from '../startup-error.mjs';
try {
  await import('../build-core.mjs');
  const { start } = await import('../server.mjs');
  await start({ brainDir: process.argv[2] });
  console.log('GbrainX local is listening on 127.0.0.1:4747');
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
