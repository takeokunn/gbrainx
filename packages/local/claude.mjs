import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAX_OUTPUT_BYTES = 1024 * 1024;
const diagnosticMessages = [
  [/not logged in/i, 'Not logged in. Please run /login.'],
  [/rate.?limit|too many requests/i, 'Rate limit reached.'],
  [/authentication failed|unauthorized/i, 'Authentication failed.'],
  [/connection refused/i, 'Connection refused.'],
  [/network error/i, 'Network error.'],
  [/unknown option|unrecognized option/i, 'Unrecognized command option.'],
];
const safeDiagnostic = (value) => diagnosticMessages.find(([pattern]) => pattern.test(value))?.[1] ?? '[REDACTED]';
const failed = (code, exitCode = null, result = null, stderr = []) => ({ ok: false, code, exitCode, result, stderr });
const allowedKeywords = new Set(['$schema', 'type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'maximum', 'description', 'title']);

function validSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema) || Object.keys(schema).some((key) => !allowedKeywords.has(key))) return false;
  if (!['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'].includes(schema.type)) return false;
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || !schema.enum.length || schema.enum.some((v) => v !== null && typeof v === 'object'))) return false;
  if (schema.type === 'object') {
    const properties = schema.properties ?? {};
    if (!properties || typeof properties !== 'object' || Array.isArray(properties) || !Object.values(properties).every(validSchema)) return false;
    if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some((key) => typeof key !== 'string' || !Object.hasOwn(properties, key)))) return false;
    if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') return false;
  }
  if (schema.type === 'array' && !validSchema(schema.items)) return false;
  for (const key of ['minItems', 'maxItems', 'minLength', 'maxLength']) if (schema[key] !== undefined && (!Number.isSafeInteger(schema[key]) || schema[key] < 0)) return false;
  for (const key of ['minimum', 'maximum']) if (schema[key] !== undefined && (typeof schema[key] !== 'number' || !Number.isFinite(schema[key]))) return false;
  return true;
}

function matchesSchema(value, schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return false;
  if (Object.keys(schema).some((key) => !allowedKeywords.has(key))) return false;
  if (schema.enum && (!Array.isArray(schema.enum) || !schema.enum.some((item) => Object.is(item, value)))) return false;
  switch (schema.type) {
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const properties = schema.properties ?? {};
      if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return false;
      const required = schema.required ?? [];
      if (!Array.isArray(required) || required.some((key) => typeof key !== 'string' || !Object.hasOwn(value, key))) return false;
      if (schema.additionalProperties !== undefined && schema.additionalProperties !== false && schema.additionalProperties !== true) return false;
      return Object.entries(value).every(([key, item]) => Object.hasOwn(properties, key)
        ? matchesSchema(item, properties[key]) : schema.additionalProperties !== false);
    }
    case 'array':
      return Array.isArray(value) && (schema.minItems === undefined || value.length >= schema.minItems)
        && (schema.maxItems === undefined || value.length <= schema.maxItems)
        && !!schema.items && value.every((item) => matchesSchema(item, schema.items));
    case 'string':
      return typeof value === 'string' && (schema.minLength === undefined || [...value].length >= schema.minLength)
        && (schema.maxLength === undefined || [...value].length <= schema.maxLength);
    case 'number':
    case 'integer':
      return typeof value === 'number' && Number.isFinite(value) && (schema.type !== 'integer' || Number.isInteger(value))
        && (schema.minimum === undefined || value >= schema.minimum) && (schema.maximum === undefined || value <= schema.maximum);
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    default: return false;
  }
}

export async function runClaude({ prompt, schema, model, systemPrompt, executable = process.env.GBRAINX_CLAUDE_EXECUTABLE || 'claude', timeoutMs = 120000 }) {
  if (typeof prompt !== 'string' || typeof executable !== 'string' || !executable || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || (systemPrompt !== undefined && typeof systemPrompt !== 'string')) {
    return failed('invalid_input');
  }
  if (!validSchema(schema)) return failed('invalid_schema');
  let schemaJson;
  try { schemaJson = JSON.stringify(schema); } catch { return failed('invalid_schema'); }
  if (!schemaJson || (model !== undefined && (typeof model !== 'string' || !model))) return failed('invalid_input');
  const args = ['-p', '--output-format', 'json', '--json-schema', schemaJson, '--tools', ''];
  if (model) args.push('--model', model);
  let scratch;
  if (systemPrompt !== undefined) {
    try {
      scratch = await mkdtemp(join(tmpdir(), 'gbrainx-prompt-'));
      const path = join(scratch, 'prompt');
      await writeFile(path, systemPrompt, { mode: 0o600, flag: 'wx' });
      args.push('--append-system-prompt-file', path);
    } catch {
      if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => {});
      return failed('prompt_file_failed');
    }
  }

  const outcome = await new Promise((resolve) => {
    let child;
    try { child = spawn(executable, args, { stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' }); }
    catch { resolve(failed('unavailable')); return; }
    const terminate = () => {
      if (process.platform !== 'win32' && child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); return; } catch { /* Process may already have exited. */ }
      }
      child.kill('SIGKILL');
    };
    const stdout = [];
    const stderr = [];
    let bytes = 0;
    let failure;
    const timer = setTimeout(() => { failure ??= 'timeout'; terminate(); }, timeoutMs);
    const collect = (chunk, isStdout) => {
      bytes += chunk.length;
      if (bytes > MAX_OUTPUT_BYTES) { failure ??= 'output_too_large'; terminate(); return; }
      if (isStdout) stdout.push(chunk);
      else stderr.push(chunk);
    };
    child.stdout.on('data', (chunk) => collect(chunk, true));
    child.stderr.on('data', (chunk) => collect(chunk, false));
    child.stdin.on('error', () => { failure ??= 'process_failed'; });
    child.on('error', () => { failure ??= 'unavailable'; });
    child.on('close', (code) => {
      clearTimeout(timer);
      let result;
      try { result = JSON.parse(Buffer.concat(stdout).toString('utf8')); } catch { /* Invalid JSON is reported below. */ }
      const message = typeof result?.result === 'string' ? safeDiagnostic(result.result) : null;
      const lines = Buffer.concat(stderr).toString('utf8').split(/\r?\n/).filter(Boolean).slice(0, 3).map(safeDiagnostic);
      if (failure) { resolve(failed(failure, code !== null && code >= 0 ? code : null, message, lines)); return; }
      if (code !== 0) { resolve(failed('process_failed', code, message, lines)); return; }
      if (!result) { resolve(failed('invalid_json', code, message, lines)); return; }
      if (!result || typeof result !== 'object' || result.is_error === true || !Object.hasOwn(result, 'structured_output') || !matchesSchema(result.structured_output, schema)) {
        resolve(failed('invalid_output', code, message, lines)); return;
      }
      resolve({ ok: true, value: result.structured_output });
    });
    child.stdin.end(prompt);
  });
  if (scratch) {
    try { await rm(scratch, { recursive: true, force: true }); }
    catch { return failed('prompt_file_failed'); }
  }
  return outcome;
}
