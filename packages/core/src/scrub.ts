import type { Page } from './index';

export type ScrubChange = { kind: string; before: string; after: string };
export type ScrubResult = { markdown: string; scrubbed: { kind: string; count: number }[]; changes: ScrubChange[]; remaining: number };
export type ForbiddenDictionary = { terms: string[]; shared: string[] };

const patterns: { kind: string; pattern: RegExp; group?: number }[] = [
  { kind: 'STRIPE_KEY', pattern: /\bsk_(?:live|test)_[0-9A-Za-z]{8,}/g },
  { kind: 'API_KEY', pattern: /\bsk-[0-9A-Za-z_-]{16,}/g },
  { kind: 'AWS_KEY', pattern: /AKIA[0-9A-Z]{16}/g },
  { kind: 'GITHUB_TOKEN', pattern: /\bgh[pousr]_[0-9A-Za-z]{20,}/g },
  { kind: 'JWT', pattern: /(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]+/g },
  { kind: 'CONNECTION', pattern: /\b[a-zA-Z][a-zA-Z0-9+.-]{0,31}:\/\/[^\s/@]+@/g },
  { kind: 'QUERY_TOKEN', pattern: /[?&](?:access_token|token|api_key|apikey|key|secret|password)=([^&#\s]+)/gi, group: 1 },
  { kind: 'ENV', pattern: /^[ \t]*(?:export[ \t]+)?[A-Za-z_][A-Za-z0-9_]{0,127}[ \t]*=[ \t]*("[^\r\n]*|'[^\r\n]*|[^\s#]+)/gm, group: 1 },
  { kind: 'EMAIL', pattern: /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,8}/g },
  { kind: 'HOST', pattern: /[\w.-]{1,253}\.(?:local|internal|corp)\b/gi },
  { kind: 'IP', pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
];

function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let result = 0;
  for (const count of counts.values()) { const p = count / value.length; result -= p * Math.log2(p); }
  return result;
}

const homePath = /(?:\/(?:Users|home)\/[^/\s\\]+(?:\/|\\)|\b[A-Za-z]:\\Users\\[^/\s\\]+\\)/gi;
const gbrainPath = /~[\\/]\.gbrain(?:[\\/](?:\\[ \t]|[^\s\]})"'<>,;])*)?(?=$|[\s\]})"'<>,;])/gi;

function scrubSourceMetadata(input: string, replace: (value: string) => string): string {
  const lines = input.split(/(?<=\n)|(?<=\r)(?!\n)/);
  let start = -1;
  let fence = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = '';
      continue;
    }
    if (fence || !/^\uFEFF?(?:---|\.\.\.)[ \t]*(?:#.*)?(?:\r\n|\n|\r)?$/.test(line)) continue;
    if (start < 0) {
      if (line.replace(/^\uFEFF/, '').startsWith('---')) start = i;
      continue;
    }
    for (let j = start + 1; j < i; j++) {
      const explicit = /^[ \t]*(?:-[ \t]+)?\?[ \t]+["']?(raw_source|source_path|source_file|source_uri|source_url|import_source|transcript_source|original_source|origin|source)["']?[ \t]*(?:\r\n|\n|\r)$/i.exec(lines[j]);
      if (explicit && j + 1 < i) {
        const item = /^([ \t]*:[ \t]*)([^\r\n]*)(\r\n|\n|\r|$)/.exec(lines[j + 1]);
        if (item) {
          let value = item[2];
          let end = j + 2;
          const indent = /^[ \t]*/.exec(lines[j + 1])![0].length;
          while (end < i && (!lines[end].trim() || (/^[ \t]+\S/.test(lines[end]) && /^[ \t]*/.exec(lines[end])![0].length > indent))) {
            value += item[3] + lines[end].replace(/(?:\r\n|\n|\r)$/, '');
            lines[end++] = '';
          }
          const purchased = explicit[1].toLowerCase() === 'source' && /^(?:gbrainx|"gbrainx"|'gbrainx')\s*(?:#.*)?$/i.test(item[2]);
          if (!purchased || value !== item[2]) replace(value);
          lines[j] = purchased ? `source: gbrainx${item[3]}` : '';
          lines[j + 1] = '';
          j = end - 1;
          continue;
        }
      }
      const flow = /[{,][ \t]*["']?(?:raw_source|source_path|source_file|source_uri|source_url|import_source|transcript_source|original_source|origin|source)["']?[ \t]*:/i.test(lines[j])
        || /[{,][ \t]*"[^"\r\n]*\\/.test(lines[j]);
      if (flow) {
        const value = lines[j].replace(/(?:\r\n|\n|\r)$/, '');
        const newline = lines[j].slice(value.length);
        const purchase = /[{,][ \t]*["']?source["']?[ \t]*:[ \t]*(?:gbrainx|"gbrainx"|'gbrainx')[ \t]*(?=[,}])/i.test(value);
        const indent = /^[ \t]*/.exec(value)![0];
        replace(value);
        lines[j] = purchase ? `${indent}source: gbrainx${newline}` : '';
        continue;
      }
      const match = /^([ \t]*(?:-[ \t]+)*("(?:[^"\\]|\\.)*"|'[^']*'|[A-Za-z_][A-Za-z0-9_-]*)[ \t]*:[ \t]*)([^\r\n]*)(\r\n|\n|\r|$)/.exec(lines[j]);
      const baseIndent = /^[ \t]*/.exec(lines[j])![0].length;
      const nextIsContinuation = j + 1 < i && /^[ \t]+\S/.test(lines[j + 1])
        && !/^[ \t]+["']?[A-Za-z_][A-Za-z0-9_-]*["']?[ \t]*:/.test(lines[j + 1]);
      if (!match) continue;
      const rawKey = match[2].replace(/^["']|["']$/g, '');
      const key = rawKey.replace(/\\x([0-9a-f]{2})|\\u([0-9a-f]{4})/gi, (_, x: string, u: string) => String.fromCharCode(parseInt(x ?? u, 16))).toLowerCase();
      if (!/^(?:raw_source|source_path|source_file|source_uri|source_url|import_source|transcript_source|original_source|origin|source)$/.test(key) && !rawKey.includes('\\')) continue;
      const purchased = key === 'source' && /^(?:gbrainx|"gbrainx"|'gbrainx')\s*(?:#.*)?$/i.test(match[3]);
      if (purchased) {
        if (nextIsContinuation) {
          const parts: string[] = [];
          let end = j + 1;
          while (end < i && /^[ \t]+\S/.test(lines[end])
            && !/^[ \t]+["']?[A-Za-z_][A-Za-z0-9_-]*["']?[ \t]*:/.test(lines[end])) {
            parts.push(lines[end].replace(/(?:\r\n|\n|\r)$/, ''));
            lines[end++] = '';
          }
          replace(parts.join(match[4]));
          j = end - 1;
        }
        continue;
      }
      let value = match[3];
      let end = j + 1;
      const quote = value[0] === '"' || value[0] === "'" ? value[0] : '';
      const hasClosingQuote = (text: string, offset: number): boolean => {
        for (let k = offset; k < text.length; k++) {
          if (quote === '"' && text[k] === '\\') { k++; continue; }
          if (text[k] !== quote) continue;
          if (quote === "'" && text[k + 1] === "'") { k++; continue; }
          return true;
        }
        return false;
      };
      if (quote && !hasClosingQuote(value, 1)) {
        while (end < i) {
          const next = lines[end].replace(/(?:\r\n|\n|\r)$/, '');
          value += match[4] + next;
          lines[end++] = '';
          if (hasClosingQuote(next, 0)) break;
        }
      } else if (!quote) {
        while (end < i && (!lines[end].trim() || (/^[ \t]+\S/.test(lines[end]) && /^[ \t]*/.exec(lines[end])![0].length > baseIndent))) {
          value += match[4] + lines[end].replace(/(?:\r\n|\n|\r)$/, '');
          lines[end++] = '';
        }
      }
      replace(value);
      lines[j] = '';
      j = end - 1;
    }
    start = -1;
  }
  return lines.join('');
}

function wordSlug(value: string): boolean {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(value)) return false;
  return value.split('-').filter((part) => /^[a-z]{3,}$/.test(part)).length >= 2;
}

function pathComponent(value: string): boolean {
  if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) return true;
  const uuidSuffix = /^(.*)-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.exec(value);
  if (uuidSuffix) value = uuidSuffix[1];
  if (wordSlug(value)) return true;
  if (!/^(?:[a-z0-9]+(?:[-_][a-z0-9]+)*|[A-Z][a-z]+)$/.test(value)) return false;
  return value.split(/[-_]/).every((part) => {
    const transitions = part.match(/(?<=[a-z])(?=[0-9])|(?<=[0-9])(?=[a-z])/g);
    const randomLike = part.length >= 20 && /[a-z]/.test(part) && /[0-9]/.test(part) && entropy(part) >= 4;
    return !randomLike && (transitions?.length ?? 0) <= 2 && !/^[a-f0-9]{20,}$/.test(part);
  });
}

function entropySecret(value: string): boolean {
  if (/^sk-[A-Za-z0-9_-]{16,}$/.test(value)) return true;
  if (/^[a-f0-9]{20,}$/i.test(value) && /[a-f]/i.test(value) && /[0-9]/.test(value)) return entropy(value.toLowerCase()) >= 3.2;
  if (value.startsWith('REDACTED_') || entropy(value) < 4) return false;
  if (value.includes('-') && pathComponent(value)) return false;
  if (value.includes('/')) {
    const parts = value.split('/').filter(Boolean);
    if (parts.length > 1 && parts.every(pathComponent)) return false;
  }
  return true;
}

function replaceTerm(text: string, term: string, replace: () => string): string {
  const bounded = /^[A-Za-z0-9]+$/.test(term);
  let cursor = 0;
  let search = 0;
  const parts: string[] = [];
  while (true) {
    const index = text.indexOf(term, search);
    if (index < 0) break;
    const end = index + term.length;
    if (bounded && (/[A-Za-z0-9]/.test(text[index - 1] ?? '') || /[A-Za-z0-9]/.test(text[end] ?? ''))) {
      search = index + 1;
      continue;
    }
    parts.push(text.slice(cursor, index), replace());
    cursor = end;
    search = end;
  }
  parts.push(text.slice(cursor));
  return parts.join('');
}

// Capitalised only because they start a sentence; a name is never one of these. Words that double as
// names (Will, May, Mark) are deliberately absent.
const SENTENCE_STARTERS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'Then', 'When', 'Where', 'What', 'Which', 'While', 'Who', 'Why', 'How',
  'And', 'But', 'For', 'From', 'With', 'Without', 'Not', 'Its', 'Our', 'Your', 'Their', 'Also', 'Each', 'Any', 'All', 'Some',
  'After', 'Before', 'Because', 'Since', 'Until', 'Once', 'Use', 'Using', 'Do', 'Does', 'Did', 'Are', 'Was', 'Were', 'Has',
  'Have', 'Had', 'Can', 'Could', 'Should', 'Would', 'Must', 'Only', 'Both', 'Either', 'Neither', 'Here', 'Note', 'See', 'Let',
]);

export function buildForbiddenDictionary(excluded: Page[], retained: string[]): ForbiddenDictionary {
  const terms = new Set<string>();
  for (const page of excluded) {
    const words = (page.markdown.match(/\b[A-Z][a-zA-Z]{2,}\b/g) ?? []).filter((word) => !SENTENCE_STARTERS.has(word));
    for (const term of [page.title, page.id, ...words]) {
      if (term.trim()) terms.add(term.trim());
    }
  }
  const all = [...terms].sort((a, b) => b.length - a.length || a.localeCompare(b));
  const shared = all.filter((term) => retained.some((text) => text.includes(term)));
  return { terms: all, shared };
}

export function scrubDetailed(input: string, dictionary: ForbiddenDictionary = { terms: [], shared: [] }): ScrubResult {
  let markdown = input;
  const changes: ScrubChange[] = [];
  const replacements = new Map<string, string>();
  const counts = new Map<string, number>();
  const record = (kind: string, value: string): string => {
    const key = `${kind}\0${value}`;
    let replacement = replacements.get(key);
    if (!replacement) {
      const number = (counts.get(kind) ?? 0) + 1;
      counts.set(kind, number);
      replacement = `[REDACTED_${kind}_${number}]`;
      replacements.set(key, replacement);
    }
    changes.push({ kind, before: value, after: replacement });
    return replacement;
  };
  const begin = '-----BEGIN ';
  let cursor = 0;
  let copied = 0;
  const pemParts: string[] = [];
  while (true) {
    const start = markdown.indexOf(begin, cursor);
    if (start < 0) break;
    const lineEnd = markdown.indexOf('\n', start);
    if (lineEnd < 0) break;
    const header = markdown.slice(start, lineEnd).trimEnd();
    const match = /^-----BEGIN ([A-Z ]{0,32}PRIVATE KEY)-----$/.exec(header);
    if (!match) { cursor = lineEnd + 1; continue; }
    const endMarker = `-----END ${match[1]}-----`;
    const end = markdown.indexOf(endMarker, lineEnd);
    if (end < 0) break;
    const stop = end + endMarker.length;
    pemParts.push(markdown.slice(copied, start), record('PRIVATE_KEY', markdown.slice(start, stop)));
    cursor = stop;
    copied = stop;
  }
  pemParts.push(markdown.slice(copied));
  markdown = pemParts.join('');
  markdown = markdown.replace(homePath, (value) => {
    changes.push({ kind: 'HOME_PATH', before: value, after: '~/' });
    return '~/';
  });
  markdown = markdown.replace(gbrainPath, (value) => record('GBRAIN_PATH', value));
  markdown = scrubSourceMetadata(markdown, (value) => record('SOURCE', value));
  for (const { kind, pattern, group } of patterns) {
    markdown = markdown.replace(pattern, (...args: unknown[]) => {
      const whole = args[0] as string;
      const value = group ? args[group] as string : whole;
      if (/^\[REDACTED_[A-Z_]+_\d+\]$/.test(value)) return whole;
      const replacement = record(kind, value);
      return group ? whole.slice(0, whole.lastIndexOf(value)) + replacement : replacement;
    });
  }
  markdown = markdown.replace(/[A-Za-z0-9+/_=-]{20,}/g, (value) => {
    if (!entropySecret(value)) return value;
    return record('ENTROPY', value);
  });
  for (const term of dictionary.terms) {
    if (!term || !markdown.includes(term)) continue;
    markdown = markdown.split(/(\[REDACTED_[A-Z_]+_\d+\])/g).map((part) => {
      if (/^\[REDACTED_[A-Z_]+_\d+\]$/.test(part)) return part;
      return replaceTerm(part, term, () => record('NAME', term));
    }).join('');
  }
  const scrubbed = [...new Set(changes.map((change) => change.kind))].map((kind) => ({ kind, count: changes.filter((change) => change.kind === kind).length }));
  return { markdown, scrubbed, changes, remaining: scanWithoutRescan(markdown, dictionary) };
}

function scanWithoutRescan(markdown: string, dictionary: ForbiddenDictionary): number {
  let count = 0;
  count += [...markdown.matchAll(homePath)].length;
  count += [...markdown.matchAll(gbrainPath)].length;
  scrubSourceMetadata(markdown, () => { count++; return ''; });
  if (/-----BEGIN [A-Z ]{0,32}PRIVATE KEY-----/.test(markdown)) count++;
  for (const { pattern, group } of patterns) {
    for (const match of markdown.matchAll(pattern)) {
      if (!/^\[REDACTED_[A-Z_]+_\d+\]$/.test(group ? match[group] : match[0])) count++;
    }
  }
  for (const match of markdown.matchAll(/[A-Za-z0-9+/_=-]{20,}/g)) {
    if (entropySecret(match[0])) count++;
  }
  const parts = markdown.split(/\[REDACTED_[A-Z_]+_\d+\]/g);
  for (const term of dictionary.terms) {
    if (!term) continue;
    let found = false;
    for (const part of parts) {
      if (!part.includes(term)) continue;
      replaceTerm(part, term, () => { found = true; return ''; });
      if (found) break;
    }
    if (found) count++;
  }
  return count;
}

export function rescan(markdown: string, dictionary?: ForbiddenDictionary): number {
  return scanWithoutRescan(markdown, dictionary ?? { terms: [], shared: [] });
}
