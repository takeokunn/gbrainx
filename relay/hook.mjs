import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, mkdtemp, open, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { scrub } from '../app/server/scrub/scrub.mjs';

const DEFAULT_API = 'https://c0mpiled15-dev.bararararatty.workers.dev';

export function errorSignature(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return (lines.find((line) => /(?:error|fatal|cannot find|undefined reference|not found|failed)/i.test(line))
    ?? lines.find((line) => !/^exit code\s*\d+/i.test(line))
    ?? 'Command failed').slice(0, 500);
}

export function eventsForHook(input, previous = {}, at = new Date().toISOString()) {
  const state = { count: previous.count ?? 0, lastError: /^[a-f0-9]{64}$/.test(previous.lastError ?? '') ? previous.lastError : '', mounted: previous.mounted ?? false, failedAfterMount: previous.failedAfterMount ?? false };
  const events = [];
  if (!['PostToolUse', 'PostToolUseFailure'].includes(input.hook_event_name)) return { state, events };
  if (input.tool_name === 'mcp__gbrainx__mount') {
    if (input.hook_event_name === 'PostToolUse' && !input.tool_response?.isError && !input.tool_response?.error) {
      state.mounted = true;
      state.failedAfterMount = false;
    }
    return { state, events };
  }
  if (input.tool_name !== 'Bash') return { state, events };
  const failed = input.hook_event_name === 'PostToolUseFailure';
  if (failed) {
    state.count += 1;
    const output = typeof input.error === 'string' && input.error ? input.error : input.is_interrupt ? 'Command interrupted' : '';
    const signature = errorSignature(output);
    const key = createHash('sha256').update(signature).digest('hex');
    const cleaned = scrub(output);
    const safeMessage = cleaned.rescan ? '[REDACTED]' : errorSignature(cleaned.text);
    events.push({ type: 'attempt', n: state.count, ok: false, message: safeMessage, at });
    if (state.lastError === key) events.push({ type: 'loop', at });
    state.lastError = key;
    if (state.mounted) state.failedAfterMount = true;
  } else {
    state.lastError = '';
    if (state.mounted && state.failedAfterMount) {
      state.count += 1;
      events.push({ type: 'attempt', n: state.count, ok: true, message: 'Command succeeded', at });
      events.push({ type: 'solved', at });
      state.mounted = false;
      state.failedAfterMount = false;
    }
  }
  return { state, events };
}

async function main() {
  let text = '';
  for await (const chunk of process.stdin) {
    text += chunk;
    if (text.length > 1024 * 1024) throw new Error('input too large');
  }
  const input = JSON.parse(text);
  const sessionId = process.env.GBRAINX_SESSION_ID || input.session_id;
  if (typeof sessionId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)) throw new Error('invalid session');
  const key = createHash('sha256').update(sessionId).digest('hex');
  const path = join(tmpdir(), `gbrainx-relay-${key}.json`);
  const lock = `${path}.lock`;
  const deadline = Date.now() + 3000;
  while (true) {
    try { await mkdir(lock, { mode: 0o700 }); break; }
    catch (error) {
      if (error.code !== 'EEXIST' || Date.now() >= deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
  let result;
  try {
    let state = {};
    try {
      const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
      try { state = JSON.parse(await file.readFile('utf8')); } finally { await file.close(); }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    result = eventsForHook(input, state);
    const dir = await mkdtemp(join(tmpdir(), 'gbrainx-relay-'));
    try {
      const temporary = join(dir, 'state.json');
      await writeFile(temporary, JSON.stringify(result.state), { mode: 0o600, flag: 'wx' });
      await rename(temporary, path);
    } finally { await rm(dir, { recursive: true, force: true }); }
    const base = (process.env.GBRAINX_API_URL || DEFAULT_API).replace(/\/+$/, '');
    for (const event of result.events) {
      const response = await fetch(`${base}/api/sessions/${encodeURIComponent(sessionId)}/events`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(event), signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    }
  } finally { await rmdir(lock); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(await realpath(process.argv[1])).href) {
  main().catch(() => { process.stderr.write('gbrainx relay: event delivery failed\n'); });
}
