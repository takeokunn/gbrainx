import type { Page } from './index';
import { classifyParagraphs, type Paragraph } from './prune';
import { buildForbiddenDictionary, rescan, type ForbiddenDictionary } from './scrub';

// rescan is pure for a fixed dictionary and the same sentences recur across paragraphs and pages.
function memoRescan(forbidden: ForbiddenDictionary): (text: string) => number {
  const seen = new Map<string, number>();
  return (text) => {
    let count = seen.get(text);
    if (count === undefined) { count = rescan(text, forbidden); seen.set(text, count); }
    return count;
  };
}
import { resolveLink } from './links';

export type DistilledField = 'symptom' | 'cause' | 'fix' | 'avoid' | 'verify';
export type CitedText = { text: string; sourceId: string };
export type DistilledPack = {
  fields: Record<DistilledField, CitedText[]>;
  errorSignatures: string[];
  sourceIds: string[];
  nodes: { id: string; links: string[] }[];
  fallbackCandidates?: { field?: DistilledField; text: string; sourceId: string; confidence: number }[];
  emptyFieldText?: string;
  omittedCount?: number;
};

const fields: DistilledField[] = ['symptom', 'cause', 'fix', 'avoid', 'verify'];
const headings: [DistilledField, RegExp][] = [
  ['symptom', /症状|symptom/i], ['cause', /原因|cause/i],
  ['fix', /直し方|fix/i], ['avoid', /避ける|avoid/i], ['verify', /確認|verify/i],
];

export function distill(pages: Page[], paragraphs: Paragraph[] = classifyParagraphs(pages), dictionary?: ForbiddenDictionary): DistilledPack {
  const result: DistilledPack = {
    fields: { symptom: [], cause: [], fix: [], avoid: [], verify: [] },
    errorSignatures: [], sourceIds: [], nodes: [],
  };
  for (const page of pages.filter((item) => item.keep)) {
    result.nodes.push({ id: page.id, links: page.links });
    let current: DistilledField | undefined;
    for (const paragraph of paragraphs.filter((item) => item.pageId === page.id)) {
      const sourceId = paragraph.id;
      if (paragraph.keep) result.sourceIds.push(sourceId);
      let text: string[] = [];
      const flush = () => {
        const content = text.join('\n').trim();
        if (paragraph.keep && current && content) result.fields[current].push({ text: content, sourceId });
        text = [];
      };
      for (const line of paragraph.markdown.split(/\r?\n/)) {
        const heading = /^##\s+(.+?)\s*#*\s*$/.exec(line);
        if (heading) {
          flush();
          current = headings.find(([, pattern]) => pattern.test(heading[1]))?.[0];
        } else {
          text.push(line);
        }
      }
      flush();
    }
  }
  const keptIds = new Set(pages.filter((page) => page.keep && page.class !== 'purchased').map((page) => page.id));
  const retained = paragraphs.filter((paragraph) => paragraph.keep && paragraph.class === 'expertise' && keptIds.has(paragraph.pageId));
  const retainedIds = new Set(retained.map((paragraph) => paragraph.pageId));
  const derived = buildForbiddenDictionary(pages.filter((page) => !retainedIds.has(page.id)), retained.map((paragraph) => paragraph.markdown));
  const forbidden: ForbiddenDictionary = { terms: [...new Set([...derived.terms, ...(dictionary?.terms ?? [])])], shared: [] };
  const scan = memoRescan(forbidden);
  const ids = result.nodes.map(({ id }) => id);
  const incoming = new Map(ids.map((id) => [id, 0]));
  for (const node of result.nodes) {
    for (const link of new Set(node.links)) {
      const target = resolveLink(link, ids);
      if (target && target !== node.id) incoming.set(target, (incoming.get(target) ?? 0) + 1);
    }
  }
  result.omittedCount = 0;
  for (const field of fields) {
    result.fields[field].sort((a, b) => (incoming.get(b.sourceId.slice(0, b.sourceId.lastIndexOf('#'))) ?? 0) - (incoming.get(a.sourceId.slice(0, a.sourceId.lastIndexOf('#'))) ?? 0));
    result.omittedCount += Math.max(0, result.fields[field].length - 3);
    result.fields[field] = result.fields[field].slice(0, 3).flatMap((entry) => {
      if (entry.text.length <= 100) return [entry];
      result.omittedCount!++;
      if (scan(entry.text) !== 0) return [];
      let end = 99;
      if (/[\uD800-\uDBFF]/.test(entry.text[end - 1])) end--;
      for (const match of entry.text.matchAll(/\[REDACTED_[A-Z_]+(?:_\d+)?\]|~\//g)) {
        if (match.index < end && match.index + match[0].length > end) end = match.index;
      }
      return [{ ...entry, text: `${entry.text.slice(0, end)}…` }];
    });
  }
  while (distilledMarkdown(result).length > 1800) {
    const field = [...fields].reverse().find((key) => result.fields[key].length > 0);
    if (!field) break;
    result.fields[field].pop();
    result.omittedCount++;
  }
  const candidates = retained.flatMap((paragraph) => paragraph.markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
    .split(/\r?\n/).filter((line) => !/^\s*#/.test(line)).join(' ')
    .split(/(?<=[。！？!?])\s*|(?<=\.)\s+/)
    .map((text) => text.trim()).filter((text) => text && scan(text) === 0)
    .map((text) => ({ text, sourceId: paragraph.id, confidence: 0.5 })));
  result.fallbackCandidates = fields.filter((field) => result.fields[field].length === 0)
    .flatMap((field) => rankByField(candidates, field).slice(0, 5).map((candidate) => ({ field, ...candidate })));
  result.errorSignatures = keywordPhrases(retained, pages, scan);
  return result;
}

// Cues that make a sentence read like the field it would fill; a link-only sentence is the weakest candidate.
const fieldCues: Record<DistilledField, RegExp> = {
  symptom: /\b(duplicate|twice|double|error|errors|fail|fails|failed|failure|exception|timeout|stuck|broken|repeated|crash|bug|can create|can cause)\b|症状|エラー|失敗|重複|二重/i,
  cause: /\b(because|cause|causes|due to|since|reason|derived|treated as|lacks?|missing)\b|原因|ため/i,
  fix: /^(use|import|pass|set|add|retry|apply|replace|run|call|change|configure|record)\b|\b(should|fix|solution)\b|修正|直し方|使う/i,
  avoid: /\b(do not|don't|never|avoid|not use|must not|should not|generating a new)\b|避け|しない|禁止/i,
  verify: /\b(check|verify|confirm|test|ensure|detect|assert|validate)\b|確認|検証|テスト/i,
};

function rankByField<T extends { text: string }>(candidates: T[], field: DistilledField): T[] {
  const score = (text: string) => (fieldCues[field].test(text) ? 2 : 0) - (text.includes('[[') ? 3 : 0);
  return candidates.map((candidate, index) => ({ candidate, index, score: score(candidate.text) }))
    .sort((a, b) => b.score - a.score || a.index - b.index).map(({ candidate }) => candidate);
}

const stopWords = new Set(['about', 'after', 'also', 'and', 'any', 'are', 'because', 'been', 'before', 'being', 'both', 'can', 'could', 'does', 'each', 'even', 'every', 'for', 'from', 'have', 'into', 'its', 'may', 'more', 'most', 'must', 'not', 'only', 'other', 'over', 'same', 'should', 'some', 'such', 'than', 'that', 'the', 'their', 'then', 'there', 'these', 'they', 'this', 'those', 'use', 'used', 'using', 'was', 'were', 'when', 'where', 'which', 'while', 'who', 'will', 'with', 'would', 'you', 'your']);
const fieldHeading = /症状|原因|直し方|避ける|確認|symptom|cause|fix|avoid|verify/i;

// Short search keyword phrases: page titles and headings first, then the most shared content words of the retained pages.
function keywordPhrases(retained: Paragraph[], pages: Page[], scan: (text: string) => number): string[] {
  const clean = (value: string) => value.replace(/`[^`]*`|\[\[[^\]]*\]\]|\S*[\\/]\S*|\d+/g, ' ')
    .replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const pageIds = [...new Set(retained.map(({ pageId }) => pageId))];
  const phrases: string[] = [];
  const add = (value: string, limit: number) => {
    const phrase = clean(value);
    if (phrase && phrase.length <= 40 && phrases.length < limit && scan(phrase) === 0
      && !phrases.some((existing) => existing.toLowerCase() === phrase.toLowerCase())) phrases.push(phrase);
  };
  for (const id of pageIds) {
    // A title equal to the page id is only the file name, not something the author wrote.
    const title = pages.find((page) => page.id === id)?.title ?? '';
    if (title !== id) add(title, 2);
    for (const paragraph of retained.filter(({ pageId }) => pageId === id)) {
      for (const line of paragraph.markdown.split(/\r?\n/)) {
        const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
        if (heading && !fieldHeading.test(heading[1])) add(heading[1], 2);
      }
    }
  }
  const pageWords = new Map<string, Set<string>>();
  const bigrams = new Map<string, number>();
  const spelled = new Map<string, string>();
  for (const paragraph of retained) {
    const body = paragraph.markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '').split(/\r?\n/).filter((line) => !/^\s*#/.test(line)).join(' ');
    for (const sentence of body.split(/[.!?,;:。！？]+/)) {
      // Cleaning can join fragments into a forbidden term (digits removed), so check both forms.
      if (scan(sentence) !== 0 || scan(clean(sentence)) !== 0) continue;
      const original = clean(sentence).split(' ');
      const words = original.map((word) => /^[a-z][a-z'-]{3,}$/i.test(word) && !stopWords.has(word.toLowerCase()) ? word.toLowerCase() : '');
      words.forEach((word, index) => {
        if (!word) return;
        if (!spelled.has(word)) spelled.set(word, original[index]);
        (pageWords.get(word) ?? pageWords.set(word, new Set()).get(word)!).add(paragraph.pageId);
        if (words[index + 1]) {
          const key = `${word} ${words[index + 1]}`;
          bigrams.set(key, (bigrams.get(key) ?? 0) + 1);
          // Forbidden-term matching is case-sensitive, so keep the author's casing for the check.
          if (!spelled.has(key)) spelled.set(key, `${original[index]} ${original[index + 1]}`);
        }
      });
    }
  }
  const ranked = [...pageWords].sort((a, b) => b[1].size - a[1].size);
  const used = new Set<string>();
  for (const [word] of ranked) {
    if (used.has(word)) continue;
    const best = [...bigrams].filter(([phrase]) => phrase.split(' ').includes(word)).sort((a, b) => b[1] - a[1])[0]?.[0];
    const phrase = best ?? word;
    // Overlapping phrases would spend the 3-5 slots on one topic.
    if (phrase.split(' ').some((part) => used.has(part))) continue;
    const before = phrases.length;
    add(spelled.get(phrase)!, 5);
    if (phrases.length > before) phrase.split(' ').forEach((part) => used.add(part));
  }
  return phrases;
}

export function distilledMarkdown(pack: DistilledPack): string {
  return fields.map((field) => `## ${field}\n\n${!pack.fields[field].some(({ text }) => text.trim()) && pack.emptyFieldText ? pack.emptyFieldText : pack.fields[field]
    .flatMap(({ text, sourceId }) => text.split(/(?<=[。！？!?])\s*|(?<=\.)\s+|\n+/)
      .map((sentence) => sentence.trim()).filter(Boolean).map((sentence) => `${sentence} [${sourceId}]`))
    .join('\n\n')}`).join('\n\n');
}

export type DistillationCheck = {
  cited: boolean;
  withinLength: boolean;
  connected: boolean;
  isolatedPageIds: string[];
  passed: boolean;
};

function pageGraph(nodes: DistilledPack['nodes']): Map<string, Set<string>> {
  const ids = [...new Set(nodes.map(({ id }) => id))];
  const graph = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const node of nodes) {
    for (const target of node.links) {
      const resolved = resolveLink(target, ids);
      if (resolved !== undefined && resolved !== node.id) {
        graph.get(node.id)!.add(resolved);
        graph.get(resolved)!.add(node.id);
      }
    }
  }
  return graph;
}

export function checkDistillation(pack: DistilledPack): DistillationCheck {
  const sources = new Set(pack.sourceIds);
  const entries = fields.flatMap((field) => pack.fields[field]);
  const cited = entries.every(({ text, sourceId }) => !text.trim() || (Boolean(sourceId.trim()) && sources.has(sourceId)));
  const withinLength = distilledMarkdown(pack).length / 4 <= (pack.emptyFieldText?.trim() ? 500 : 2000);
  const isolatedPageIds = [...pageGraph(pack.nodes)].filter(([, neighbors]) => neighbors.size === 0).map(([id]) => id);
  const connected = pack.nodes.length > 0 && isolatedPageIds.length === 0;
  return { cited, withinLength, connected, isolatedPageIds, passed: cited && withinLength && (Boolean(pack.emptyFieldText?.trim()) || connected) };
}

export type StaticEvaluation = {
  format: boolean;
  citations: boolean;
  rescan: boolean;
  length: boolean;
  copying: boolean;
  isolatedPageIds: string[];
  orphanCount: number;
  passed: boolean;
};
export type EvaluationInput = { pack: DistilledPack; testNames: string[]; testCode: string[]; dictionary?: ForbiddenDictionary };

export function evaluateStatic({ pack, testNames, testCode, dictionary }: EvaluationInput): StaticEvaluation {
  if (!pack.fields || !fields.every((field) => Array.isArray(pack.fields[field]))) {
    const isolatedPageIds = [...pageGraph(pack.nodes)].filter(([, neighbors]) => neighbors.size === 0).map(([id]) => id);
    return { format: false, citations: false, rescan: false, length: false, copying: false, isolatedPageIds, orphanCount: isolatedPageIds.length, passed: false };
  }
  const body = distilledMarkdown(pack);
  const check = checkDistillation(pack);
  const allowEmpty = Boolean(pack.emptyFieldText?.trim());
  const format = fields.every((field) => allowEmpty || pack.fields[field].some(({ text }) => Boolean(text.trim())))
    && pack.errorSignatures.length >= 3 && pack.errorSignatures.length <= 5
    && pack.errorSignatures.every((value) => Boolean(value.trim()) && !/[\d\\/]/.test(value))
    && (allowEmpty || check.connected);
  const citations = check.cited;
  const clean = rescan(body, dictionary) === 0;
  const length = check.withinLength;
  const copying = [...testNames, ...testCode].every((value) => !value.trim() || !body.includes(value));
  return { format, citations, rescan: clean, length, copying, isolatedPageIds: check.isolatedPageIds, orphanCount: check.isolatedPageIds.length, passed: format && citations && clean && length && copying };
}

export function evaluateKeywords(markdown: string, keywords: string[]): { passed: boolean; missing: string[] } {
  const missing = keywords.filter((keyword) => !keyword || !markdown.includes(keyword));
  return { passed: keywords.length > 0 && missing.length === 0, missing };
}

export type KnowledgeTestResult = { without: string; with: string; passed: boolean };
export type RecordedRunTest = { without: string; with: string; passed: boolean; recording: string; recorded: true };
export type VersionEvaluation = {
  packId: string;
  version: string;
  static: StaticEvaluation;
  keywords: { passed: boolean; missing: string[] };
  knowledgeTest?: KnowledgeTestResult;
  runTest?: RecordedRunTest;
};
