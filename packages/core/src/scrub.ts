import type { Page } from './index';

export type ScrubChange = { kind: string; before: string; after: string };
export type ScrubResult = { markdown: string; scrubbed: { kind: string; count: number }[]; changes: ScrubChange[]; remaining: number };
export type ForbiddenDictionary = { terms: string[]; shared: string[] };

const patterns: { kind: string; pattern: RegExp; group?: number }[] = [
  { kind: 'STRIPE_KEY', pattern: /\bsk_(?:live|test)_[0-9A-Za-z]{8,}/g },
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

export function buildForbiddenDictionary(excluded: Page[], retained: string[]): ForbiddenDictionary {
  const terms = new Set<string>();
  for (const page of excluded) {
    for (const term of [page.title, page.id, ...(page.markdown.match(/\b[A-Z][a-zA-Z]{2,}\b/g) ?? [])]) {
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
    if (value.startsWith('REDACTED_') || entropy(value) < 4) return value;
    return record('ENTROPY', value);
  });
  for (const term of dictionary.terms) {
    if (!term || !markdown.includes(term)) continue;
    markdown = markdown.split(/(\[REDACTED_[A-Z_]+_\d+\])/g).map((part) => {
      if (/^\[REDACTED_[A-Z_]+_\d+\]$/.test(part)) return part;
      const pieces = part.split(term);
      return pieces.map((piece, index) => index === 0 ? piece : record('NAME', term) + piece).join('');
    }).join('');
  }
  const scrubbed = [...new Set(changes.map((change) => change.kind))].map((kind) => ({ kind, count: changes.filter((change) => change.kind === kind).length }));
  return { markdown, scrubbed, changes, remaining: scanWithoutRescan(markdown, dictionary) };
}

function scanWithoutRescan(markdown: string, dictionary: ForbiddenDictionary): number {
  let count = 0;
  if (/-----BEGIN [A-Z ]{0,32}PRIVATE KEY-----/.test(markdown)) count++;
  for (const { pattern, group } of patterns) {
    for (const match of markdown.matchAll(pattern)) {
      if (!/^\[REDACTED_[A-Z_]+_\d+\]$/.test(group ? match[group] : match[0])) count++;
    }
  }
  for (const match of markdown.matchAll(/[A-Za-z0-9+/_=-]{20,}/g)) {
    if (!match[0].startsWith('REDACTED_') && entropy(match[0]) >= 4) count++;
  }
  const unmasked = markdown.replace(/\[REDACTED_[A-Z_]+_\d+\]/g, '');
  for (const term of dictionary.terms) if (term && unmasked.includes(term)) count++;
  return count;
}

export function rescan(markdown: string, dictionary?: ForbiddenDictionary): number {
  return scanWithoutRescan(markdown, dictionary ?? { terms: [], shared: [] });
}
