import { buildForbiddenDictionary, rescan, scrubDetailed, type ForbiddenDictionary } from './scrub';
import { buy } from './commerce';
import { checkDistillation, distilledMarkdown, evaluateKeywords, evaluateStatic, type DistilledField, type DistilledPack } from './distill';
import { classifyParagraphs } from './prune';
import { resolveLink } from './links';
import { doubleChargeSeed } from './double-charge-seed';
export * from './scrub';
export { resolveLink } from './links';
export * from './prune';
export * from './distill';
export * from './import-files';
export * from './store';
export * from './commerce';

export type PageClass = 'expertise' | 'personal' | 'customer' | 'secret' | 'purchased';
export type Page = { id: string; title: string; markdown: string; links: string[]; class: PageClass; keep: boolean };
export type Pack = {
  id: string; title: string; version: string; domain: string;
  errorSignatures: string[]; nodes: string[]; markdown: string; summary: string; pages: { id: string; markdown: string }[];
  scrubbed: { kind: string; count: number }[];
  eval: { without: string; with: string; recorded: true };
  priceUsd: number; author: 'you' | 'seed'; createdAt: string;
};
export type Tx = {
  id: string; packId: string; sessionId: string; at: string; amountUsd: number; authorUsd: number; feeUsd: number;
  via: 'web' | 'mcp'; result: 'running' | 'solved' | 'unsolved'; pagesUsed: string[];
};
export type Session = { id: string; startedAt: string; spentUsd: number; calls: { tool: 'search' | 'buy' | 'load'; at: string; summary: string; txId?: string }[] };
export type Store = {
  version: 1; rev: number; brain: { pages: Page[] }; packs: Pack[];
  wallet: { buyerUsd: number; perPurchaseCapUsd: number; sessionCapUsd: number };
  ledger: Tx[]; sessions: Session[];
};

export function scrub(markdown: string): { markdown: string; scrubbed: { kind: string; count: number }[]; remaining: number } {
  const result = scrubDetailed(markdown);
  return { markdown: result.markdown.replace(/\[REDACTED_([A-Z_]+)_\d+\]/g, (match, kind: string) => kind === 'NAME' ? match : `[REDACTED_${kind}]`), scrubbed: result.scrubbed, remaining: result.remaining };
}

function isPurchased(markdown: string): boolean {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)?.[1];
  return frontmatter !== undefined && /^source[ \t]*:[ \t]*(?:gbrainx|"gbrainx"|'gbrainx')[ \t]*(?:#.*)?$/m.test(frontmatter);
}

export function classify(page: Page): PageClass {
  if (page.class === 'purchased' || isPurchased(page.markdown)) return 'purchased';
  const scrubbed = scrubDetailed(page.markdown);
  const sensitive = (kind: string) => kind !== 'HOME_PATH' && kind !== 'GBRAIN_PATH' && kind !== 'SOURCE';
  if (scrubbed.scrubbed.some(({ kind }) => sensitive(kind))
    || scrubbed.changes.some(({ kind, before }) => (kind === 'SOURCE' || kind === 'GBRAIN_PATH')
      && scrubDetailed(kind === 'GBRAIN_PATH' ? before.replace(/^~[\\/]\.gbrain[\\/]?/i, '') : before)
        .scrubbed.some((entry) => sensitive(entry.kind)))) return 'secret';
  const phone = [...page.markdown.matchAll(/\+?\d[\d ()-]*/g)].some((match) => {
    let candidate = match[0].trimEnd();
    let end = candidate.length;
    while (end > 0 && (candidate[end - 1] === '-' || candidate[end - 1] === '(')) end--;
    candidate = candidate.slice(0, end).trimEnd();
    const before = page.markdown[match.index - 1] ?? '';
    const after = page.markdown[match.index + candidate.length] ?? '';
    const digits = candidate.replace(/\D/g, '').length;
    return !/[A-Za-z0-9-]/.test(before) && !/[A-Za-z0-9-]/.test(after)
      && !/^\d{4}-\d{2}-\d{2}$/.test(candidate)
      && /[ ()+-]/.test(candidate) && digits >= 9 && digits <= 15;
  });
  if (/^customer-/i.test(page.id) || phone) return 'customer';
  if (/standup|1on1|oncall|retro|休暇/i.test(`${page.id}\n${page.markdown}`)) return 'personal';
  return 'expertise';
}

export function parse(files: { name: string; markdown: string }[]): Page[] {
  return files.filter(({ name }) => /\.md$/i.test(name)).map(({ name, markdown }) => {
    const id = name.split(/[\\/]/).pop()!.replace(/\.md$/i, '');
    const title = /^#\s+(.+)$/m.exec(markdown)?.[1].trim() || id;
    const links = [...markdown.matchAll(/\[\[([^\][|]+)(?:\|[^\][]*)?\]\]/g)].map((match) => match[1].trim());
    const page: Page = { id, title, markdown, links, class: 'expertise', keep: true };
    page.class = classify(page);
    page.keep = page.class === 'expertise';
    return page;
  });
}

export type PackInput = { title: string; version: string; domain: string; errorSignatures: string[]; eval: Pack['eval']; priceUsd?: number; author?: Pack['author']; createdAt: string; existingIds?: string[]; forbiddenDictionary?: ForbiddenDictionary; staticEvaluation: { distilled: DistilledPack; testNames: string[]; testCode: string[]; keywords: string[] } };
export type StaticEvaluationIssue = { code: 'invalid_input' | 'format' | 'connected' | 'citations' | 'length' | 'summary_copying' | 'page_copying' | 'markdown_copying' | 'keyword_count' | 'keyword_invalid' | 'keyword_missing' | 'forbidden_term' | 'rescan'; location?: 'metadata' | 'summary' | 'markdown' | { pageId: string } };
export class StaticEvaluationError extends Error {
  constructor(public readonly issues: StaticEvaluationIssue[], message = 'Static evaluation failed') {
    super(message);
    this.name = 'StaticEvaluationError';
  }
}
type RedactionEvidence = { generated: Set<string>; existing: Set<string> };
function buildPack(pages: Page[], input: PackInput): { pack: Pack; redactions: PackRedaction[] } {
  if (!input.staticEvaluation || !Array.isArray(input.staticEvaluation.testNames) || !Array.isArray(input.staticEvaluation.testCode) || !Array.isArray(input.staticEvaluation.keywords) || !input.staticEvaluation.distilled) throw new StaticEvaluationError([{ code: 'invalid_input' }], 'Static evaluation input is required');
  const { testNames, testCode, keywords } = input.staticEvaluation;
  if (![...testNames, ...testCode].some((value) => typeof value === 'string' && value.trim()) || [...testNames, ...testCode].some((value) => typeof value !== 'string')) throw new StaticEvaluationError([{ code: 'invalid_input' }], 'Static evaluation input is required');
  const signatures = input.errorSignatures.map((value) => value.trim()).filter(Boolean);
  if (!signatures.length) throw new Error('At least one error signature is required');
  if (!input.title.trim()) throw new Error('A title is required');
  let hash = 0xcbf29ce484222325n;
  for (const char of input.title) { hash ^= BigInt(char.codePointAt(0)!); hash = BigInt.asUintN(64, hash * 0x100000001b3n); }
  const baseId = input.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `pack-${hash.toString(36)}`;
  const existingIds = new Set(input.existingIds ?? []);
  let id = baseId;
  for (let suffix = 2; existingIds.has(id); suffix++) id = `${baseId}-${suffix}`;
  if (typeof input.eval !== 'object' || input.eval === null || Object.keys(input.eval).sort().join(',') !== 'recorded,with,without'
    || typeof input.eval.without !== 'string' || typeof input.eval.with !== 'string' || input.eval.recorded !== true) throw new Error('Invalid evaluation');
  if (input.author !== undefined && input.author !== 'you' && input.author !== 'seed') throw new Error('Invalid author');
  const priceUsd = input.priceUsd === undefined ? 0.5 : input.priceUsd;
  if (!Number.isFinite(priceUsd) || priceUsd < 0) throw new Error('Invalid price');
  const kept = pages.filter((page) => page.keep && page.class !== 'purchased' && !isPurchased(page.markdown));
  if (!kept.length) throw new Error('At least one kept page is required');
  const retainedIds = new Set(kept.map((page) => page.id));
  const derivedDictionary = buildForbiddenDictionary(pages.filter((page) => !retainedIds.has(page.id)), kept.map((page) => page.markdown));
  const dictionary: ForbiddenDictionary = {
    terms: [...new Set([...derivedDictionary.terms, ...(input.forbiddenDictionary?.terms ?? [])])],
    shared: [...new Set([...derivedDictionary.shared, ...(input.forbiddenDictionary?.shared ?? [])])],
  };
  const normalize = (value: string) => value.replace(/\[REDACTED_([A-Z_]+)_\d+\]/g, (match, kind: string) => kind === 'NAME' ? match : `[REDACTED_${kind}]`);
  const scrubPackText = (value: string) => {
    const result = scrubDetailed(value, dictionary);
    return { ...result, markdown: normalize(result.markdown) };
  };
  const checkRemaining = (value: string, remaining: number, location: StaticEvaluationIssue['location']) => {
    if (!remaining) return;
    const issues: StaticEvaluationIssue[] = [];
    if (scrubDetailed(value, dictionary).changes.some(({ kind }) => kind === 'NAME')) issues.push({ code: 'forbidden_term', location });
    if (rescan(value) > 0 || !issues.length) issues.push({ code: 'rescan', location });
    throw new StaticEvaluationError(issues, 'Sensitive data remains after scrubbing');
  };
  const evidence = (): RedactionEvidence => ({ generated: new Set(), existing: new Set() });
  const remember = (target: RedactionEvidence, original: string, changes: { kind: string; after: string }[]) => {
    for (const match of original.matchAll(/\[REDACTED_[A-Z_]+(?:_\d+)?\]|~\//g)) target.existing.add(normalize(match[0]));
    for (const change of changes) target.generated.add(change.kind === 'HOME_PATH' ? '~/' : normalize(change.after));
  };
  const metadata = [input.title, input.version, input.domain, ...input.errorSignatures, input.eval.without, input.eval.with, input.createdAt, ...kept.map((page) => page.id)];
  const metadataIssues: StaticEvaluationIssue[] = [];
  if (metadata.some((value) => scrubDetailed(value, dictionary).changes.some(({ kind }) => kind === 'NAME'))) metadataIssues.push({ code: 'forbidden_term', location: 'metadata' });
  if (metadata.some((value) => scrub(value).scrubbed.length > 0)) metadataIssues.push({ code: 'rescan', location: 'metadata' });
  if (metadataIssues.length) throw new StaticEvaluationError(metadataIssues, 'Sensitive data in pack metadata');
  const byId = new Map(kept.map((page) => [page.id, page]));
  if (byId.size !== kept.length) throw new Error('Duplicate page id');
  const ids = [...byId.keys()];
  const ordered: Page[] = [];
  const visited = new Set<string>();
  for (const page of kept) {
    const pending = [page];
    while (pending.length) {
      const next = pending.pop()!;
      if (visited.has(next.id)) continue;
      visited.add(next.id); ordered.push(next);
      for (let i = next.links.length - 1; i >= 0; i--) {
        const target = resolveLink(next.links[i], ids);
        const linked = target === undefined ? undefined : byId.get(target);
        if (linked) pending.push(linked);
      }
    }
  }
  const source = ordered.map((page) => `## [[${page.id}]]\n\n${page.markdown}`).join('\n\n');
  const result = scrubPackText(`${source}\n\n## Sources\n\n${ordered.map((page) => `- [[${page.id}]]`).join('\n')}`);
  checkRemaining(result.markdown, result.remaining, 'markdown');
  const pageEvidence = new Map<string, RedactionEvidence>();
  const safePages = ordered.map((page) => {
    const sanitized = scrubPackText(page.markdown);
    checkRemaining(sanitized.markdown, sanitized.remaining, { pageId: page.id });
    const item = evidence();
    remember(item, page.markdown, sanitized.changes);
    pageEvidence.set(page.id, item);
    return { id: page.id, markdown: sanitized.markdown };
  });
  const fields: DistilledField[] = ['symptom', 'cause', 'fix', 'avoid', 'verify'];
  const provided = input.staticEvaluation.distilled;
  const validSources = new Set(classifyParagraphs(ordered).filter((paragraph) => paragraph.class === 'expertise' || paragraph.class === 'personal').map((paragraph) => paragraph.id));
  if (!provided.fields || !Array.isArray(provided.errorSignatures) || signatures.join('\n') !== provided.errorSignatures.join('\n')) throw new StaticEvaluationError([{ code: 'invalid_input' }]);
  const sanitizedFields = {} as DistilledPack['fields'];
  const summaryEvidence = evidence();
  const malformed: StaticEvaluationIssue[] = [];
  for (const field of fields) {
    if (!Array.isArray(provided.fields[field])) { malformed.push({ code: 'invalid_input' }); continue; }
    sanitizedFields[field] = provided.fields[field].flatMap((entry) => {
      if (!entry || typeof entry.text !== 'string' || typeof entry.sourceId !== 'string') { malformed.push({ code: 'invalid_input' }); return []; }
      if (!validSources.has(entry.sourceId)) { malformed.push({ code: 'citations' }); return []; }
      const result = scrubPackText(entry.text);
      checkRemaining(result.markdown, result.remaining, 'summary');
      remember(summaryEvidence, entry.text, result.changes);
      return [{ text: result.markdown, sourceId: entry.sourceId }];
    });
  }
  if (malformed.length) throw new StaticEvaluationError(malformed.filter((issue, index) => malformed.findIndex((other) => other.code === issue.code) === index));
  const emptyFieldText = provided.emptyFieldText;
  if (emptyFieldText !== undefined && (typeof emptyFieldText !== 'string' || !emptyFieldText.trim())) throw new StaticEvaluationError([{ code: 'invalid_input' }]);
  if (emptyFieldText !== undefined) checkRemaining(emptyFieldText, rescan(emptyFieldText, dictionary), 'summary');
  const distilled: DistilledPack = { fields: sanitizedFields, errorSignatures: signatures, sourceIds: [...validSources], nodes: ordered.map(({ id, links }) => ({ id, links: links.map((link) => resolveLink(link, ids) ?? link) })), emptyFieldText };
  while (distilledMarkdown(distilled).length > 2000) {
    const entries = fields.flatMap((field) => distilled.fields[field]);
    if (!entries.length) throw new StaticEvaluationError([{ code: 'length' }]);
    const longest = entries.reduce((a, b) => a.text.length >= b.text.length ? a : b);
    if (longest.text.length <= 2) {
      if (!emptyFieldText) throw new StaticEvaluationError([{ code: 'length' }]);
      const field = fields.find((key) => distilled.fields[key].includes(longest))!;
      distilled.fields[field] = distilled.fields[field].filter((entry) => entry !== longest);
      continue;
    }
    let end = Math.max(1, longest.text.length - (distilledMarkdown(distilled).length - 2000) - 1);
    if (/[\uD800-\uDBFF]/.test(longest.text[end - 1])) end--;
    for (const match of longest.text.matchAll(/\[REDACTED_[A-Z_]+(?:_\d+)?\]|~\//g)) {
      if (match.index < end && match.index + match[0].length > end) end = match.index;
    }
    longest.text = longest.text.slice(0, end) + (end < longest.text.length - 1 ? '…' : '');
  }
  const summary = distilledMarkdown(distilled);
  const targets = [...testNames, ...testCode].filter((value) => value.trim());
  const evaluation = evaluateStatic({ pack: distilled, testNames, testCode, dictionary });
  const issues: StaticEvaluationIssue[] = [];
  const connected = checkDistillation(distilled).connected;
  if (!connected && !emptyFieldText) issues.push({ code: 'connected' });
  if (!evaluation.format && (connected || emptyFieldText || !fields.every((field) => distilled.fields[field].some(({ text }) => Boolean(text.trim()))) || signatures.length < 3 || signatures.length > 5 || signatures.some((value) => !value.trim() || /[\d\\/]/.test(value)))) issues.push({ code: 'format' });
  if (!evaluation.citations) issues.push({ code: 'citations' });
  if (!evaluation.length) issues.push({ code: 'length' });
  if (!evaluation.copying) issues.push({ code: 'summary_copying', location: 'summary' });
  if (keywords.length < 2 || keywords.length > 3) issues.push({ code: 'keyword_count' });
  const validKeywords = keywords.filter((value) => typeof value === 'string' && value.trim());
  if (validKeywords.length !== keywords.length) issues.push({ code: 'keyword_invalid' });
  if (validKeywords.length && !evaluateKeywords(summary, validKeywords).passed) issues.push({ code: 'keyword_missing', location: 'summary' });
  if (targets.some((target) => result.markdown.includes(target))) issues.push({ code: 'markdown_copying', location: 'markdown' });
  for (const page of safePages) if (targets.some((target) => page.markdown.includes(target))) issues.push({ code: 'page_copying', location: { pageId: page.id } });
  const outputs = [{ text: summary, location: 'summary' as const }, { text: result.markdown, location: 'markdown' as const }, ...safePages.map((page) => ({ text: page.markdown, location: { pageId: page.id } }))];
  for (const output of outputs) {
    if (scrubDetailed(output.text, dictionary).changes.some(({ kind }) => kind === 'NAME')) issues.push({ code: 'forbidden_term', location: output.location });
    if (rescan(output.text) > 0) issues.push({ code: 'rescan', location: output.location });
  }
  if (issues.length) throw new StaticEvaluationError(issues);
  const pack: Pack = { id, title: input.title, version: input.version, domain: input.domain, errorSignatures: signatures, nodes: ordered.map((page) => page.id), markdown: result.markdown, summary, pages: safePages, scrubbed: result.scrubbed, eval: input.eval, priceUsd, author: input.author ?? 'you', createdAt: input.createdAt };
  return { pack, redactions: collectPackRedactions(pack, summaryEvidence, pageEvidence) };
}

export function createPack(pages: Page[], input: PackInput): Pack {
  return buildPack(pages, input).pack;
}

export type PackRedaction = { location: 'summary' | { pageId: string }; symbol: string; kind: string; origin: 'generated' | 'existing' | 'ambiguous' };

export function previewPackRedactions(pages: Page[], input: PackInput): PackRedaction[] {
  return buildPack(pages, input).redactions;
}

function collectPackRedactions(pack: Pack, summaryEvidence: RedactionEvidence, pageEvidence: Map<string, RedactionEvidence>): PackRedaction[] {
  const found: PackRedaction[] = [];
  const collect = (text: string, location: PackRedaction['location'], source: RedactionEvidence) => {
    const markers = /\[REDACTED(?:_[A-Z0-9_]*)?\]?|~\//g;
    for (const match of text.matchAll(markers)) {
      const symbol = match[0];
      const generated = source.generated.has(symbol);
      const existing = source.existing.has(symbol);
      if (symbol === '~/' && !generated) continue;
      const origin = generated && existing ? 'ambiguous' : generated ? 'generated' : 'existing';
      if (symbol === '~/') {
        found.push({ location, symbol, kind: 'HOME_PATH', origin });
      } else {
        const label = /^\[REDACTED_([A-Z_]+?)(?:_\d+)?\]$/.exec(symbol);
        if (!label) throw new Error('Incomplete redaction marker');
        found.push({ location, symbol, kind: label[1], origin });
      }
    }
  };
  collect(pack.summary, 'summary', summaryEvidence);
  for (const page of pack.pages) collect(page.markdown, { pageId: page.id }, pageEvidence.get(page.id)!);
  return found;
}

function words(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/\S+/g, (word) => /[\\/]/.test(word) ? ' ' : word);
  const result = new Set(clean.match(/[a-z]+/g) ?? []);
  for (const match of clean.matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu)) {
    const chars = Array.from(match[0]);
    if (chars.length === 1) result.add(chars[0]);
    for (let i = 0; i < chars.length - 1; i++) result.add(chars[i] + chars[i + 1]);
  }
  return result;
}
function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection++;
  return intersection / (a.size + b.size - intersection);
}
const searchStopWords = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
export type SearchResult = { id: string; title: string; description: string; priceUsd: number; score: number; owned: boolean };
export function search(query: string, store: Store): SearchResult[] {
  const queryWords = new Set([...words(query)].filter((word) => !searchStopWords.has(word)));
  const owned = new Set(store.ledger.map((tx) => tx.packId));
  return store.packs.map((pack) => {
    const fields = [...pack.errorSignatures, pack.title, ...pack.nodes].map(words);
    const scores = fields.map((field) => {
      let matches = 0;
      for (const word of queryWords) if (field.has(word)) matches++;
      const coverage = matches >= 3 ? matches / queryWords.size : 0;
      return Math.max(coverage, similarity(queryWords, field));
    });
    return { id: pack.id, title: pack.title, description: pack.domain, priceUsd: pack.priceUsd, owned: owned.has(pack.id), score: Math.max(0, ...scores) };
  })
    .filter(({ score }) => score >= 0.2).sort((a, b) => b.score - a.score).slice(0, 5);
}

export function purchase(store: Store, packId: string, sessionId: string, via: 'web' | 'mcp', at: string, txId: string): { ok: true; store: Store; tx: Tx } | { ok: false; reason: string; code: import('./commerce').CommerceCode } {
  const result = buy(store, packId, sessionId, via, at, txId, store.rev, 1);
  if (!result.ok) return { ok: false, reason: result.code, code: result.code };
  return { ok: true, store: result.store, tx: result.tx };
}

export function createInitialStore(): Store {
  const common = { scrubbed: [], eval: { without: 'Not recorded', with: 'Not recorded', recorded: true as const }, author: 'seed' as const, createdAt: '2026-01-01T00:00:00.000Z' };
  return { version: 1, rev: 0, brain: { pages: [] }, wallet: { buyerUsd: 10, perPurchaseCapUsd: 1, sessionCapUsd: 3 }, ledger: [], sessions: [], packs: [
    { ...common, id: 'stripe-webhook-signature-errors', title: 'Stripe Webhook Signature Errors', version: 'v3', domain: 'payments', errorSignatures: ['webhook signature verification failed', 'raw body parsing'], nodes: ['stripe-webhook-signature', 'raw-body-parsing'], markdown: 'Verify the webhook signature against the raw request body.', summary: 'Verify the webhook signature against the raw request body.', pages: [{ id: 'stripe-webhook-signature', markdown: 'Verify the webhook signature against the raw request body.' }, { id: 'raw-body-parsing', markdown: 'Keep the raw request body for verification.' }], priceUsd: 0.5 },
    { ...common, id: 'postgres-zero-downtime-migrations', title: 'Postgres Zero-Downtime Migrations', version: 'v2', domain: 'data', errorSignatures: ['database migration downtime', 'add column safely'], nodes: ['pg-add-column-safely'], markdown: 'Add columns in stages and migrate data before enforcing constraints.', summary: 'Add columns in stages and migrate data before enforcing constraints.', pages: [{ id: 'pg-add-column-safely', markdown: 'Add columns in stages and migrate data before enforcing constraints.' }], priceUsd: 0.8 },
    structuredClone(doubleChargeSeed),
  ] };
}

export function createSkillMarkdown(pack: Pack): string {
  const suffix = ' のときに使う。';
  const prefix = `${pack.domain} の専門知識。`;
  if (prefix.length + suffix.length > 1000) throw new Error('Domain is too long');
  let signatures = pack.errorSignatures.slice(0, 2).join('、').slice(0, 1000 - prefix.length - suffix.length);
  if (/[\uD800-\uDBFF]$/.test(signatures)) signatures = signatures.slice(0, -1);
  const description = prefix + signatures + suffix;
  return scrub(`---\nname: ${JSON.stringify(pack.id)}\ndescription: ${JSON.stringify(description)}\n---\n\n${pack.markdown}\n`).markdown;
}

function utf8(value: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of value) {
    let code = char.codePointAt(0)!;
    if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return new Uint8Array(bytes);
}
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320); }
  return (crc ^ 0xffffffff) >>> 0;
}
export function createSkillZip(pack: Pack): Uint8Array {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pack.id)) throw new Error('Invalid pack id');
  const name = utf8(`.claude/skills/${pack.id}/SKILL.md`);
  const content = utf8(createSkillMarkdown(pack));
  if (name.length > 0xffff || content.length > 0xffffffff - name.length - 76) throw new Error('Skill is too large for ZIP');
  const localSize = 30 + name.length + content.length;
  const centralSize = 46 + name.length;
  const zip = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(zip.buffer);
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  const crc = crc32(content);
  u32(0, 0x04034b50); u16(4, 20); u16(6, 0x800); u16(12, 0x21); u32(14, crc); u32(18, content.length); u32(22, content.length); u16(26, name.length);
  zip.set(name, 30); zip.set(content, 30 + name.length);
  const c = localSize;
  u32(c, 0x02014b50); u16(c + 4, 20); u16(c + 6, 20); u16(c + 8, 0x800); u16(c + 14, 0x21); u32(c + 16, crc); u32(c + 20, content.length); u32(c + 24, content.length); u16(c + 28, name.length); zip.set(name, c + 46);
  const e = c + centralSize;
  u32(e, 0x06054b50); u16(e + 8, 1); u16(e + 10, 1); u32(e + 12, centralSize); u32(e + 16, localSize);
  return zip;
}
