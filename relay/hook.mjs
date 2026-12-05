import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_API = 'https://c0mpiled15-dev.bararararatty.workers.dev';

export function errorSignature(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return (lines.find((line) => /(?:error|fatal|cannot find|undefined reference|not found|failed)/i.test(line))
    ?? lines.find((line) => !/^exit code\s*\d+/i.test(line))
    ?? 'Command failed').slice(0, 500);
}

export function eventsForHook(input, previous = {}, at = new Date().toISOString()) {
  const state = { count: previous.count ?? 0, lastError: previous.lastError ?? '', mounted: previous.mounted ?? false };
  const events = [];
  if (input.hook_event_name !== 'PostToolUse') return { state, events };
  if (input.tool_name === 'mcp__gbrainx__mount') {
    if (!input.tool_response?.isError && !input.tool_response?.error) state.mounted = true;
    return { state, events };
  }
  if (input.tool_name !== 'Bash' || !input.tool_response || typeof input.tool_response !== 'object') return { state, events };
  const response = input.tool_response;
  const output = [response.stderr, response.stdout].filter((part) => typeof part === 'string').join('\n');
  const marker = output.match(/(?:^|\n)\s*Exit code\s+(\d+)\b/i);
  const exitCode = Number.isInteger(response.exit_code) ? response.exit_code : marker ? Number(marker[1]) : 0;
  state.count += 1;
  if (exitCode !== 0 || response.interrupted === true) {
    const signature = errorSignature(output);
    events.push({ type: 'attempt', n: state.count, ok: false, message: signature, at });
    if (state.lastError === signature) events.push({ type: 'loop', at });
    state.lastError = signature;
  } else {
    state.lastError = '';
    if (state.mounted) {
      events.push({ type: 'attempt', n: state.count, ok: true, message: 'Command succeeded', at });
      events.push({ type: 'solved', at });
      state.mounted = false;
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
  let state = {};
  try { state = JSON.parse(await readFile(path, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const result = eventsForHook(input, state);
  await writeFile(path, JSON.stringify(result.state), { mode: 0o600 });
  const base = (process.env.GBRAINX_API_URL || DEFAULT_API).replace(/\/+$/, '');
  for (const event of result.events) {
    const response = await fetch(`${base}/api/sessions/${encodeURIComponent(sessionId)}/events`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(event), signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { process.stderr.write('gbrainx relay: event delivery failed\n'); });
}
