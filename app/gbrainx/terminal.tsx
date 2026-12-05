import type { Pack } from "../../packages/core/src/index";
import type { Dict } from "../demo/i18n";
import type { TerminalPhase } from "../demo/model";
import { palette } from "../demo/palette";
import type { TerminalData } from "../demo/terminal-data";
import { fill, type getT } from "./i18n";

export type BuyerSession = {
  pack: Pack;
  query: string;
  // Null when the search did not return the pack, which the buy button treats as nothing to buy.
  score: number | null;
  phase: TerminalPhase;
  imported: boolean;
  budgetBefore: number;
  budgetAfter: number;
};

const usd = (value: number) => `$${value.toFixed(2)}`;

// The rows /demo plays for its fixed scenario, drawn from the pack the author just published.
export function buyerTerminalData(t: ReturnType<typeof getT>, dt: Dict, session: BuyerSession): TerminalData {
  const { pack, query, score, phase, imported } = session;
  const pages = pack.nodes.map((id) => `[[${id}]]`).join(" ");
  return {
    rows: [
      { phase: 0, content: <>› {fill(t.buyerPrompt, { query })}</> },
      { phase: 1, content: <>● {dt.think}<div style={{ color: palette.cyan }}>gbrainx.search("{query}")</div></> },
      { phase: 2, content: score === null ? <>⎿ {t.noMatch}</> : <>⎿ {pack.title} · {usd(pack.priceUsd)} · <span style={{ color: palette.mint }}>{t.matchScore} {Math.round(score * 100)}%</span> · {dt.secrets0}</> },
      { phase: 3, content: <><span style={{ color: palette.cyan }}>gbrainx.buy("{pack.id}")</span><div>⎿ {dt.autoBuy} · {usd(session.budgetBefore)} → {usd(session.budgetAfter)}</div></> },
      { phase: 4, content: <><span style={{ color: palette.cyan }}>gbrainx.load("{pack.id}")</span><div>⎿ {fill(t.mountedPages, { n: pack.nodes.length })} · {pages}</div><div style={{ color: palette.mutedOnNavy }}>⎿ {dt.cacheLine}</div></> },
      { phase: 5, content: <>● {fill(t.applying, { title: pack.title })}</> },
      { phase: 6, content: <span style={{ color: palette.mint }}>⎿ ✓ {t.solvedLine}<div style={{ color: "#7E97B3", paddingLeft: 36 }}>{fill(t.sources, { list: pages })}</div></span> },
      ...(imported ? [{ phase: 6 as const, content: <><div style={{ marginTop: 10 }}><span style={{ color: palette.cyan }}>$</span> gbrainx import {pack.id} --to ~/brain</div><div style={{ color: palette.mint }}>⎿ {fill(t.importedLine, { n: pack.pages.length })}</div></> }] : []),
    ],
    budget: usd(phase >= 3 ? session.budgetAfter : session.budgetBefore),
    budgetLimit: usd(session.budgetBefore),
    loadedPack: phase >= 4 ? pack.title : dt.none,
  };
}
