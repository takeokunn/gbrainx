import type { Page } from './index';
import { classifyParagraphs, type Paragraph } from './prune';
import { buildForbiddenDictionary, rescan, type ForbiddenDictionary } from './scrub';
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
      if (rescan(entry.text, forbidden) !== 0) return [];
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
    .map((text) => text.trim()).filter((text) => text && rescan(text, forbidden) === 0)
    .map((text) => ({ text, sourceId: paragraph.id, confidence: 0.5 })));
  result.fallbackCandidates = fields.filter((field) => result.fields[field].length === 0)
    .flatMap((field) => candidates.slice(0, 5).map((candidate) => ({ field, ...candidate })));
  const signatures = (result.fields.symptom.length ? result.fields.symptom : result.fallbackCandidates.filter((candidate) => candidate.field === 'symptom'))
    .flatMap(({ text }) => text.split(/[\n。.!?]+/));
  result.errorSignatures = [...new Set(signatures.map((value) => value
    .replace(/\S*[\\/]\S*/g, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((value) => Boolean(value) && rescan(value, forbidden) === 0))].slice(0, 5);
  return result;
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
