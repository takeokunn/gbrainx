#!/usr/bin/env node
import { start } from './server.mjs';
import { reportStartupError } from './startup-error.mjs';

try {
  await start({ brainDir: process.argv[2] });
  console.log('GbrainX local is listening on 127.0.0.1:4747');
} catch (error) {
  reportStartupError(error);
  process.exitCode = 1;
}
