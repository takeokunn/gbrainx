import type { StaticEvaluationIssue } from "../../packages/core/src/index";
import { FIELDS } from "./pipeline";
import type { FactoryState } from "./factory-state";
import { fill, type Dict, type Lang } from "./i18n";

// invalid_input and keyword_count cannot happen with inputs the pipeline writes itself.
const messages: Record<Exclude<StaticEvaluationIssue["code"], "invalid_input" | "keyword_count">, { ja: string; en: string }> = {
  format: { ja: "蒸留の5項目と3〜5個の検索語を確認してください。", en: "Complete the five distilled fields and provide 3–5 search terms." },
  connected: { ja: "ページ間のリンクを確認してください。", en: "Check the links between pages." },
  citations: { ja: "各項目の出典を確認してください。", en: "Check the source of each field." },
  length: { ja: "蒸留した内容を短くしてください。", en: "Shorten the distilled content." },
  summary_copying: { ja: "要約にテスト名やコードが含まれています。", en: "Remove copied test names or code from the summary." },
  page_copying: { ja: "ページにテスト名やコードが含まれています。", en: "Remove copied test names or code from the page." },
  markdown_copying: { ja: "出品本文にテスト名やコードが含まれています。", en: "Remove copied test names or code from the pack text." },
  keyword_invalid: { ja: "空でない合言葉を入力してください。", en: "Enter non-empty keywords." },
  keyword_missing: { ja: "合言葉を要約に含めてください。", en: "Include the keywords in the summary." },
  forbidden_term: { ja: "禁止語を確認してください。", en: "Check the forbidden terms." },
  rescan: { ja: "秘密情報を確認してください。", en: "Check for sensitive information." },
};

export function issueMessage(issue: StaticEvaluationIssue, lang: Lang): string {
  if (issue.code === "invalid_input" || issue.code === "keyword_count") return "";
  const text = messages[issue.code][lang];
  return typeof issue.location === "object" ? `${text} (${issue.location.pageId})` : text;
}

export type Blocker = { gate: 1 | 2 | 3 | 4; text: string };

// The first reason the pack cannot be published, with the gate it belongs to; null when nothing blocks it.
export function firstBlocker(state: FactoryState, t: Dict, lang: Lang): Blocker | null {
  if (!state.paragraphs.some((paragraph) => paragraph.keep)) return state.removedIsolatedCount > 0 ? { gate: 2, text: t.blockedConnected } : { gate: 1, text: t.blockedNoKept };
  if (!state.pruningPassed) return { gate: 1, text: t.blockedPruning };
  const distilled = state.distilled;
  if (!distilled) return { gate: 2, text: t.blockedConnected };
  const empty = FIELDS.filter((field) => !distilled.fields[field].some((entry) => entry.text.trim()));
  if (empty.length) return { gate: 2, text: fill(t.blockedFields, { list: empty.map((field) => t.fields[field]).join(t.listSep) }) };
  if (!state.distillationCheck?.passed) return { gate: 2, text: t.blockedDistill };
  if (distilled.errorSignatures.length < 3 || distilled.errorSignatures.length > 5) return { gate: 2, text: fill(t.searchTermsNeed, { n: distilled.errorSignatures.length }) };
  const preview = state.preview;
  const leak = preview?.issues.find((issue) => issue.code === "rescan" || issue.code === "forbidden_term");
  if (state.scrub?.result.remaining !== 0 || leak) return { gate: 3, text: leak ? issueMessage(leak, lang) : t.blockedScrub };
  const issue = preview?.issues.map((item) => issueMessage(item, lang)).find(Boolean);
  if (issue) return { gate: 4, text: issue };
  if (preview?.error) return { gate: 4, text: preview.error };
  if (!state.evaluation.static?.passed) return { gate: 4, text: t.blockedStatic };
  if (!state.evaluation.keyword?.passed || state.evaluation.keywords.length < 2) return { gate: 4, text: t.blockedKeywords };
  return null;
}
