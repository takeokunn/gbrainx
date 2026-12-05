import type { Page } from './index';

export type ScrubChange = { kind: string; before: string; after: string };
export type ScrubResult = { markdown: string; scrubbed: { kind: string; count: number }[]; changes: ScrubChange[]; remaining: number };
export type ForbiddenDictionary = { terms: readonly string[]; shared: readonly string[] };

// `needle` is necessary for a match: when it is absent the (slow) pattern cannot match and is skipped.
const patterns: { kind: string; pattern: RegExp; group?: number; needle?: string | RegExp }[] = [
  { kind: 'STRIPE_KEY', pattern: /\bsk_(?:live|test)_[0-9A-Za-z]{8,}/g, needle: 'sk_' },
  { kind: 'API_KEY', pattern: /\bsk-[0-9A-Za-z_-]{16,}/g, needle: 'sk-' },
  { kind: 'AWS_KEY', pattern: /AKIA[0-9A-Z]{16}/g, needle: 'AKIA' },
  { kind: 'GITHUB_TOKEN', pattern: /\bgh[pousr]_[0-9A-Za-z]{20,}/g, needle: /gh[pousr]_/ },
  { kind: 'JWT', pattern: /(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]+/g, needle: 'eyJ' },
  { kind: 'CONNECTION', pattern: /\b[a-zA-Z][a-zA-Z0-9+.-]{0,31}:\/\/[^\s/@]+@/g, needle: '://' },
  { kind: 'QUERY_TOKEN', pattern: /[?&](?:access_token|token|api_key|apikey|key|secret|password)=([^&#\s]+)/gi, group: 1, needle: /[?&](?:access_token|token|api_key|apikey|key|secret|password)=/i },
  { kind: 'ENV', pattern: /^[ \t]*(?:export[ \t]+)?[A-Za-z_][A-Za-z0-9_]{0,127}[ \t]*=[ \t]*("[^\r\n]*|'[^\r\n]*|[^\s#]+)/gm, group: 1, needle: '=' },
  { kind: 'EMAIL', pattern: /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,8}/g, needle: '@' },
  { kind: 'HOST', pattern: /[\w.-]{1,253}\.(?:local|internal|corp)\b/gi, needle: /\.(?:local|internal|corp)\b/i },
  { kind: 'IP', pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
];

// A greedy {20,} match always starts at the beginning of a run; anchoring there avoids retrying every offset inside short words.
const entropyToken = /(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_=-]{20,}/g;

const present = (text: string, needle?: string | RegExp) => needle === undefined || (typeof needle === 'string' ? text.includes(needle) : needle.test(text));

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
  // Only a line that opens or closes a front matter block does anything.
  if (!/(?:^|[\r\n])\uFEFF?(?:---|\.\.\.)/.test(input)) return input;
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

// One alternation over all terms: no match means no term occurs anywhere in the text. The cache is keyed on the
// terms themselves, so a dictionary changed after a scrub gets a fresh probe.
let lastProbe: { key: string; probe: RegExp } | undefined;
function termProbe(terms: readonly string[]): RegExp {
  const key = JSON.stringify(terms);
  if (lastProbe?.key !== key) {
    lastProbe = { key, probe: new RegExp(terms.filter(Boolean).map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)') };
  }
  return lastProbe.probe;
}

const markerSplit = /(\[REDACTED_[A-Z_]+_\d+\])/g;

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

// Capitalised only because they start a sentence, a line or a heading, or label a section; a name is never one of
// these there. Words that double as names (Will, May, Mark) are deliberately absent, and a listed word anywhere
// else in a sentence stays a term.
const SENTENCE_STARTERS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'Then', 'When', 'Where', 'What', 'Which', 'While', 'Who', 'Why', 'How',
  'And', 'But', 'For', 'From', 'With', 'Without', 'Not', 'Its', 'Our', 'Your', 'Their', 'Also', 'Each', 'Any', 'All', 'Some',
  'After', 'Before', 'Because', 'Since', 'Until', 'Once', 'Use', 'Using', 'Do', 'Does', 'Did', 'Are', 'Was', 'Were', 'Has',
  'Have', 'Had', 'Can', 'Could', 'Should', 'Would', 'Must', 'Only', 'Both', 'Either', 'Neither', 'Here', 'Note', 'See', 'Let',
  'However', 'Otherwise', 'Instead', 'First', 'Second', 'Next', 'Finally', 'Always', 'Never', 'Every', 'Most', 'Many', 'Other',
  'Another', 'Such', 'Even', 'Still', 'Today', 'Yesterday', 'Tomorrow', 'Make', 'Run', 'Check', 'Add', 'Remove', 'Keep', 'Set',
  'Symptom', 'Symptoms', 'Cause', 'Causes', 'Fix', 'Fixes', 'Avoid', 'Verify', 'Verification', 'Related', 'Summary', 'Context',
  'Background', 'Problem', 'Solution', 'Notes', 'Steps', 'Example', 'Examples', 'Overview', 'Details', 'Result', 'Results',
  'Impact', 'Workaround', 'Resolution', 'Status', 'Decision', 'Outcome', 'Question', 'Answer', 'Tags', 'Links', 'References',
  'Source', 'Sources', 'Update', 'Updates', 'Warning', 'Tip', 'Important', 'Requirements', 'Setup', 'Usage', 'Description',
  'Goal', 'Goals', 'Scope', 'Risk', 'Risks', 'Mitigation', 'Timeline', 'Incident', 'Todo', 'Requests', 'Request', 'Errors',
  'Error', 'Users', 'Calls', 'Retries', 'Logs', 'Tests', 'Jobs', 'Queries', 'Writes', 'Reads', 'Messages', 'Events', 'Responses',
]);
// Given and company names that are also lowercase English words. Capitalised at a sentence start with the lowercase
// word elsewhere, these still stay terms: "Will approved it" next to "it will fail" names a person.
const NAME_HOMOGRAPHS = new Set([
  'Will', 'May', 'Mark', 'Grace', 'Bill', 'Rose', 'Hope', 'Faith', 'Joy', 'June', 'April', 'August', 'Art', 'Bob', 'Jack',
  'Frank', 'Sue', 'Pat', 'Rob', 'Guy', 'Penny', 'Ruby', 'Amber', 'Iris', 'Lily', 'Daisy', 'Dawn', 'Summer', 'Crystal', 'Sandy',
  'Rich', 'Gene', 'Earl', 'Chase', 'Hunter', 'Victor', 'Miles', 'Grant', 'Drew', 'Lane', 'Reed', 'Wade', 'Dean', 'Cliff',
  'Glen', 'Carol', 'Holly', 'Ivy', 'Jade', 'Pearl', 'Violet', 'Heather', 'Hazel', 'Melody', 'Autumn', 'Sky', 'River', 'Forest',
  'Brook', 'Cash', 'Duke', 'Major', 'King', 'Prince', 'Sterling', 'Price', 'Bell', 'Wood', 'Stone', 'Young', 'Brown', 'Green',
  'White', 'Black', 'Gray', 'Grey', 'Hall', 'Long', 'Little', 'Hill', 'Ford', 'Banks', 'Frost', 'Snow', 'Winter', 'Storm',
  'Sunny', 'Robin', 'Jay', 'Wren', 'Max', 'Kit', 'Don', 'Ray', 'Eve', 'Nick', 'Jean', 'Sage', 'Basil', 'Clay', 'Dale', 'Rex',
  'Angel', 'Star', 'Ace', 'Mercy', 'Cook', 'Baker', 'Carter', 'Fisher', 'Mason', 'Taylor', 'Turner', 'Porter', 'Page',
  'Apple', 'Amazon', 'Oracle', 'Square', 'Stripe', 'Slack', 'Notion', 'Linear', 'Segment', 'Front', 'Loom', 'Ramp', 'Mercury',
  'Plaid', 'Chime', 'Render', 'Railway', 'Sentry', 'Honeycomb', 'Shell', 'Target', 'Gap', 'Visa', 'Delta', 'Signal',
  'Discord', 'Zoom', 'Box', 'Meta', 'Snowflake', 'Monday', 'Buffer', 'Vault', 'Consul', 'Terraform',
]);
// After a line break or sentence punctuation, optionally behind list or heading markers. Only the text just before
// the word is looked at, so a marker run longer than the window counts as mid-sentence, which keeps the term.
const startAfter = '(?:[\\r\\n]|[.!?:][ \\t]+)';
const markers = '(?:[ \\t]*(?:[-*+>]|\\d+[.)]|#{1,6})[ \\t]+)*[ \\t]*$';
const sentenceStartInside = new RegExp(startAfter + markers);
const sentenceStartAtText = new RegExp('(?:^|' + startAfter + ')' + markers);
const START_WINDOW = 24;

function startsSentence(text: string, index: number): boolean {
  const from = Math.max(0, index - START_WINDOW);
  return (from === 0 ? sentenceStartAtText : sentenceStartInside).test(text.slice(from, index));
}

// Visits the capitalised words `wanted` accepts, telling whether each one starts a sentence, a list item or a
// heading, or sits anywhere on a heading line, where ordinary words are capitalised too ("## Root Cause").
function eachCapitalised(text: string, wanted: (word: string) => boolean, visit: (word: string, start: boolean) => void): void {
  let lineEnd = -1;
  let heading = false;
  for (const match of text.matchAll(/\b[A-Z][a-zA-Z]{2,}\b/g)) {
    if (!wanted(match[0])) continue;
    if (match.index > lineEnd) {
      const lineStart = text.lastIndexOf('\n', match.index) + 1;
      lineEnd = text.indexOf('\n', match.index);
      if (lineEnd < 0) lineEnd = text.length;
      heading = /^ {0,3}#{1,6}[ \t]/.test(text.slice(lineStart, lineStart + 10));
    }
    // A possessive ("Grace's runbook", not "Today's") marks a name wherever it stands.
    const end = match.index + match[0].length;
    const possessive = (text[end] === "'" || text[end] === '’') && text[end + 1] === 's' && !SENTENCE_STARTERS.has(match[0]);
    visit(match[0], !possessive && (heading || startsSentence(text, match.index)));
  }
}

const anyWord = () => true;

export function buildForbiddenDictionary(excluded: Page[], retained: string[]): ForbiddenDictionary {
  const terms = new Set<string>();
  const startOnly = new Set<string>();
  for (const page of excluded) {
    for (const term of [page.title, page.id]) if (term.trim()) terms.add(term.trim());
    eachCapitalised(page.markdown, anyWord, (word, start) => {
      if (!start) terms.add(word);
      else if (!SENTENCE_STARTERS.has(word)) startOnly.add(word);
    });
  }
  // A word capitalised only at starts is ordinary prose when the brain also writes it lowercase and never
  // capitalises it mid-sentence. Anything else, and every name that doubles as a word, stays a term.
  const candidates = new Map<string, string>();
  for (const word of startOnly) {
    if (NAME_HOMOGRAPHS.has(word) || !/^[A-Z][a-z]+$/.test(word)) terms.add(word);
    else if (!terms.has(word)) candidates.set(word.toLowerCase(), word);
  }
  if (candidates.size) {
    const texts = [...excluded.map((page) => page.markdown), ...retained];
    const prose = new Set<string>();
    for (const text of texts) {
      // A lowercase name inside an address, a slug or a path ("kenji.tanaka@", "initech-api") is not prose.
      for (const match of text.matchAll(/(?<![\w@./:\\-])[a-z]{3,}(?![\w@/\\-]|[.:]\w)/g)) {
        const word = candidates.get(match[0]);
        if (word) prose.add(word);
      }
    }
    for (const text of retained) {
      eachCapitalised(text, (word) => prose.has(word), (word, start) => { if (!start) prose.delete(word); });
    }
    for (const word of candidates.values()) if (!prose.has(word)) terms.add(word);
  }
  const all = [...terms].sort((a, b) => b.length - a.length || a.localeCompare(b));
  // NUL cannot occur in a term that is checked against the joined text, so no match spans two paragraphs.
  const haystack = retained.join('\0');
  const shared = all.filter((term) => term.includes('\0') ? retained.some((text) => text.includes(term)) : haystack.includes(term));
  return { terms: all, shared };
}

export function scrubDetailed(input: string, dictionary: ForbiddenDictionary = { terms: [], shared: [] }): ScrubResult {
  const core = scrubOnly(input, dictionary);
  return { ...core, remaining: scanWithoutRescan(core.markdown, dictionary) };
}

// The redaction pass without the final residue scan, for callers that read only the markdown or the changes.
export function scrubOnly(input: string, dictionary: ForbiddenDictionary = { terms: [], shared: [] }): Omit<ScrubResult, 'remaining'> {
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
  for (const { kind, pattern, group, needle } of patterns) {
    if (!present(markdown, needle)) continue;
    markdown = markdown.replace(pattern, (...args: unknown[]) => {
      const whole = args[0] as string;
      const value = group ? args[group] as string : whole;
      if (/^\[REDACTED_[A-Z_]+_\d+\]$/.test(value)) return whole;
      const replacement = record(kind, value);
      return group ? whole.slice(0, whole.lastIndexOf(value)) + replacement : replacement;
    });
  }
  markdown = markdown.replace(entropyToken, (value) => {
    if (!entropySecret(value)) return value;
    return record('ENTROPY', value);
  });
  // Split once; text between markers is processed per term. A replacement is itself a marker and no match can
  // span a marker, so this equals re-splitting the whole text after every term. A term absent from the text
  // before any replacement cannot appear later, because replacing only shrinks the text between markers.
  if (dictionary.terms.length && termProbe(dictionary.terms).test(markdown)) {
    const original = markdown;
    let segments = markdown.split(markerSplit);
    for (const term of dictionary.terms) {
      if (!term || !original.includes(term)) continue;
      let first = -1;
      for (let i = 0; i < segments.length; i += 2) if (segments[i].includes(term)) { first = i; break; }
      if (first < 0) continue;
      const next = segments.slice(0, first);
      for (let i = first; i < segments.length; i++) {
        const part = segments[i];
        if (i % 2 === 1 || !part.includes(term)) { next.push(part); continue; }
        for (const piece of replaceTerm(part, term, () => record('NAME', term)).split(markerSplit)) next.push(piece);
      }
      segments = next;
    }
    markdown = segments.join('');
  }
  const scrubbed = [...new Set(changes.map((change) => change.kind))].map((kind) => ({ kind, count: changes.filter((change) => change.kind === kind).length }));
  return { markdown, scrubbed, changes };
}

function scanWithoutRescan(markdown: string, dictionary: ForbiddenDictionary): number {
  let count = 0;
  count += [...markdown.matchAll(homePath)].length;
  count += [...markdown.matchAll(gbrainPath)].length;
  scrubSourceMetadata(markdown, () => { count++; return ''; });
  if (/-----BEGIN [A-Z ]{0,32}PRIVATE KEY-----/.test(markdown)) count++;
  for (const { pattern, group, needle } of patterns) {
    if (!present(markdown, needle)) continue;
    for (const match of markdown.matchAll(pattern)) {
      if (!/^\[REDACTED_[A-Z_]+_\d+\]$/.test(group ? match[group] : match[0])) count++;
    }
  }
  for (const match of markdown.matchAll(entropyToken)) {
    if (entropySecret(match[0])) count++;
  }
  if (!dictionary.terms.length || !termProbe(dictionary.terms).test(markdown)) return count;
  const parts = markdown.split(/\[REDACTED_[A-Z_]+_\d+\]/g);
  for (const term of dictionary.terms) {
    if (!term || !markdown.includes(term)) continue;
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
