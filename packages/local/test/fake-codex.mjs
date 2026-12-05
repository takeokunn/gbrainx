#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
let input = '';
for await (const chunk of process.stdin) input += chunk;
const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(name) + 1];
if (args[0] !== 'exec' || !args.includes('--ephemeral') || !args.includes('--skip-git-repo-check') || arg('--sandbox') !== 'read-only' || !args.some((v, i) => v === '--disable' && args[i + 1] === 'shell_tool') || !args.some((v, i) => v === '--disable' && args[i + 1] === 'view_image') || readdirSync('.').length || !JSON.parse(readFileSync(arg('--output-schema'), 'utf8'))) process.exit(4);
if (input.startsWith('hang-child:')) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  writeFileSync(input.slice(11), JSON.stringify({ pid: child.pid, cwd: process.cwd() }));
  await new Promise(() => setInterval(() => {}, 1000));
}
if (input === 'hang') await new Promise(() => setInterval(() => {}, 1000));
if (input === 'login') { process.stderr.write('private text\nprivate text\nprivate text\nnot logged in\n'); process.exit(1); }
if (input === 'overflow') { process.stderr.write('x'.repeat(1100000)); await new Promise((resolve) => setTimeout(resolve, 100)); process.exit(0); }
if (input === 'large-stdout') process.stdout.write('x'.repeat(1100000));
if (input === 'large-file') { writeFileSync(arg('--output-last-message'), 'x'.repeat(1100000)); process.exit(0); }
writeFileSync(arg('--output-last-message'), JSON.stringify(input === 'invalid' ? { message: 1 } : { message: input }));
