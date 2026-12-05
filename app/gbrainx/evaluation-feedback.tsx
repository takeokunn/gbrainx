import { useMemo } from "react";
import { StaticEvaluationError, type StaticEvaluationIssue } from "../../packages/core/src/index";
import { createFactoryPack, type FactoryAction, type FactoryState } from "./factory-state";

// invalid_input and keyword_count are already listed as Create pack blockers.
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

export function EvaluationFeedback({ state, lang, dispatch }: { state: FactoryState; lang: "ja" | "en"; dispatch: (action: FactoryAction) => void }) {
  const preview = useMemo(() => {
    if (!state.distilled || !state.scrub) return null;
    try {
      createFactoryPack(state, "2000-01-01T00:00:00.000Z");
      return null;
    } catch (error) {
      if (error instanceof StaticEvaluationError) return { issues: error.issues, other: "" };
      return { issues: [], other: error instanceof Error ? error.message : String(error) };
    }
  }, [state]);
  const isolated = state.distillationCheck?.isolatedPageIds ?? [];
  return <div>
    {state.removedIsolatedCount > 0 && <p data-testid="removed-isolated-pages">{lang === "ja" ? `孤立したページを ${state.removedIsolatedCount} 件外しました` : `Removed ${state.removedIsolatedCount} isolated ${state.removedIsolatedCount === 1 ? "page" : "pages"}`}</p>}
    {state.evaluation.static && <p data-testid="orphan-count">{lang === "ja" ? `孤立したページ: ${state.evaluation.static.orphanCount} 件` : `Isolated pages: ${state.evaluation.static.orphanCount}`}</p>}
    {isolated.length > 0 && <div data-testid="isolated-pages">
      <button type="button" data-testid="select-connected-pages" onClick={() => dispatch({ type: "select-connected" })}>{lang === "ja" ? `孤立したページ（${isolated.length} 件）を外して作り直す` : `Remove ${isolated.length} isolated ${isolated.length === 1 ? "page" : "pages"} and rebuild`}</button>
    </div>}
    {preview && <div data-testid="evaluation-issues">
      {preview.issues.filter((issue) => issue.code !== "invalid_input" && issue.code !== "keyword_count").map((issue, index) => <p key={`${issue.code}-${index}`} data-testid={`evaluation-issue-${issue.code}`}>{messages[issue.code as keyof typeof messages][lang]}{typeof issue.location === "object" ? ` (${issue.location.pageId})` : ""}</p>)}
      {preview.other && <p>{preview.other}</p>}
    </div>}
  </div>;
}
