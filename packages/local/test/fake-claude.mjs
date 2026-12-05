#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const args = process.argv.slice(2);
if (!args.includes('-p') || args.includes('--bare') || args[args.indexOf('--tools') + 1] !== '' || !args.includes('--json-schema') || args[args.indexOf('--output-format') + 1] !== 'json') process.exit(4);
if (input === 'hang') await new Promise(() => setInterval(() => {}, 1000));
if (input === 'hang-child') {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 'inherit', 'inherit'] });
  child.unref();
  process.exit(0);
}
if (input === 'bad-json') { process.stdout.write('{'); process.exit(0); }
if (input === 'failure') process.exit(1);
if (input === 'overflow') { await new Promise((resolve) => process.stdout.write('x'.repeat(1100000), resolve)); process.exit(0); }
if (input === 'missing') { process.stdout.write('{}'); process.exit(0); }
if (input === 'reported-error') { process.stdout.write(JSON.stringify({ is_error: true, result: 'not logged in' })); process.exit(0); }
if (input === 'diagnostic-test') {
  process.stderr.write('Not logged in\nexample confidential text\nnetwork error\nignored line\n');
  process.stdout.write(JSON.stringify({ is_error: true, result: 'Not logged in · Please run /login' }));
  process.exit(1);
}
if (input.startsWith('leak-test')) {
  process.stderr.write(`${input}\nexample confidential text\n`);
  process.stdout.write(JSON.stringify({ is_error: true, result: input }));
  process.exit(1);
}
if (input === 'invalid') { process.stdout.write(JSON.stringify({ structured_output: { message: 1 } })); process.exit(0); }
const fileArg = args.indexOf('--append-system-prompt-file');
let prompt = '';
if (fileArg !== -1) {
  const file = args[fileArg + 1];
  if ((statSync(file).mode & 0o777) !== 0o600) process.exit(5);
  prompt = readFileSync(file, 'utf8');
}
process.stdout.write(JSON.stringify({ structured_output: { message: input, prompt } }));
