#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
let input = '';
for await (const chunk of process.stdin) input += chunk;
const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(name) + 1];
if (args[0] !== 'exec' || !args.includes('--ephemeral') || !args.includes('--skip-git-repo-check') || arg('--sandbox') !== 'read-only' || readdirSync('.').length || !JSON.parse(readFileSync(arg('--output-schema'), 'utf8'))) process.exit(4);
if (input === 'hang') await new Promise(() => setInterval(() => {}, 1000));
if (input === 'login') { process.stderr.write('not logged in\nprivate text\n'); process.exit(1); }
if (input === 'overflow') { process.stdout.write('x'.repeat(1100000)); await new Promise((resolve) => setTimeout(resolve, 100)); process.exit(0); }
if (input === 'large-file') { writeFileSync(arg('--output-last-message'), 'x'.repeat(1100000)); process.exit(0); }
writeFileSync(arg('--output-last-message'), JSON.stringify(input === 'invalid' ? { message: 1 } : { message: input }));
