import type { Page } from './index';
import { classifyParagraphs, type Paragraph } from './prune';
import { rescan, type ForbiddenDictionary } from './scrub';
import { resolveLink } from './links';

export type DistilledField = 'symptom' | 'cause' | 'fix' | 'avoid' | 'verify';
export type CitedText = { text: string; sourceId: string };
export type DistilledPack = {
  fields: Record<DistilledField, CitedText[]>;
  errorSignatures: string[];
  sourceIds: string[];
  nodes: { id: string; links: string[] }[];
  fallbackCandidates?: { text: string; sourceId: string; confidence: number }[];
};

const fields: DistilledField[] = ['symptom', 'cause', 'fix', 'avoid', 'verify'];
const headings: [DistilledField, RegExp][] = [
  ['symptom', /症状|symptom/i], ['cause', /原因|cause/i],
  ['fix', /直し方|fix/i], ['avoid', /避ける|avoid/i], ['verify', /確認|verify/i],
];

export function distill(pages: Page[], paragraphs: Paragraph[] = classifyParagraphs(pages)): DistilledPack {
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
  if (result.fields.symptom.length === 0) {
    const keptIds = new Set(pages.filter((page) => page.keep).map((page) => page.id));
    const candidates = paragraphs.filter((paragraph) => paragraph.keep && keptIds.has(paragraph.pageId))
      .map((paragraph) => ({
        text: paragraph.markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
          .split(/\r?\n/).map((line) => line.replace(/^#+\s*/, '').trim()).filter(Boolean).join(' '),
        sourceId: paragraph.id,
        confidence: 0.5,
      })).filter((candidate) => candidate.text);
    result.fallbackCandidates = candidates.slice(0, 5);
  }
  const signatures = (result.fields.symptom.length ? result.fields.symptom : result.fallbackCandidates ?? [])
    .flatMap(({ text }) => text.split(/[\n。.!?]+/));
  result.errorSignatures = [...new Set(signatures.map((value) => value
    .replace(/\S*[\\/]\S*/g, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean))].slice(0, 5);
  return result;
}

export function distilledMarkdown(pack: DistilledPack): string {
  return fields.map((field) => `## ${field}\n\n${pack.fields[field]
    .flatMap(({ text, sourceId }) => text.split(/(?<=[。！？!?])\s*|(?<=\.)\s+|\n+/)
      .map((sentence) => sentence.trim()).filter(Boolean).map((sentence) => `${sentence} [${sourceId}]`))
    .join('\n\n')}`).join('\n\n');
}

export type DistillationCheck = {
  cited: boolean;
  withinLength: boolean;
  connected: boolean;
  passed: boolean;
};

export function checkDistillation(pack: DistilledPack): DistillationCheck {
  const sources = new Set(pack.sourceIds);
  const entries = fields.flatMap((field) => pack.fields[field]);
  const cited = entries.every(({ text, sourceId }) => !text.trim() || (Boolean(sourceId.trim()) && sources.has(sourceId)));
  const withinLength = distilledMarkdown(pack).length / 4 <= 2000;
  const ids = new Set(pack.nodes.map(({ id }) => id));
  const nodeIds = [...ids];
  const linked = new Set<string>();
  for (const node of pack.nodes) {
    for (const target of node.links) {
      const resolved = resolveLink(target, nodeIds);
      if (resolved !== undefined && resolved !== node.id) { linked.add(node.id); linked.add(resolved); }
    }
  }
  const connected = pack.nodes.length > 0 && pack.nodes.every(({ id }) => linked.has(id));
  return { cited, withinLength, connected, passed: cited && withinLength && connected };
}

export type StaticEvaluation = {
  format: boolean;
  citations: boolean;
  rescan: boolean;
  length: boolean;
  copying: boolean;
  passed: boolean;
};
export type EvaluationInput = { pack: DistilledPack; testNames: string[]; testCode: string[]; dictionary?: ForbiddenDictionary };

export function evaluateStatic({ pack, testNames, testCode, dictionary }: EvaluationInput): StaticEvaluation {
  const body = distilledMarkdown(pack);
  const check = checkDistillation(pack);
  const format = fields.every((field) => pack.fields[field].some(({ text }) => Boolean(text.trim())))
    && pack.errorSignatures.length >= 3 && pack.errorSignatures.length <= 5
    && pack.errorSignatures.every((value) => Boolean(value.trim()) && !/[\d\\/]/.test(value))
    && check.connected;
  const citations = check.cited;
  const clean = rescan(body, dictionary) === 0;
  const length = check.withinLength;
  const copying = [...testNames, ...testCode].every((value) => !value.trim() || !body.includes(value));
  return { format, citations, rescan: clean, length, copying, passed: format && citations && clean && length && copying };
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
