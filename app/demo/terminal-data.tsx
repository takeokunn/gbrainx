import type { ReactNode } from "react";
import { PACK, SESSION, type TerminalPhase } from "./model";
import type { Dict } from "./i18n";
import { palette } from "./palette";

export interface TerminalRow {
  phase: TerminalPhase;
  content: ReactNode;
}

export interface TerminalData {
  rows: TerminalRow[];
  budget: string;
  budgetLimit: string;
  loadedPack: string;
}

export function demoTerminalData(t: Dict, phase: TerminalPhase, imported = false): TerminalData {
  return {
    rows: [
      { phase: 0, content: <>› {t.prompt}</> },
      { phase: 0, content: <>● {t.attempt1}<div style={{ color: palette.redOnNavy }}>⎿ ✗ {t.fail} · order #1042 · 2 charges</div></> },
      { phase: 0, content: <>● {t.attempt2}<div style={{ color: palette.redOnNavy }}>⎿ ✗ {t.fail} · order #1042 · 2 charges <span style={{ color: palette.yellow }}>↻ {t.loop}</span></div></> },
      { phase: 1, content: <>● {t.think}<div style={{ color: palette.cyan }}>gbrainx.search("{SESSION.searchQuery}")</div></> },
      { phase: 2, content: <>⎿ {PACK.title} · {PACK.price} · <span style={{ color: palette.mint }}>{t.evalPass}</span> · {t.secrets0}</> },
      { phase: 3, content: <><span style={{ color: palette.cyan }}>gbrainx.buy("{PACK.slug}")</span><div>⎿ {t.autoBuy} · {SESSION.budget.before} → {SESSION.budget.after}</div></> },
      { phase: 4, content: <><span style={{ color: palette.cyan }}>gbrainx.load("{PACK.slug}")</span><div>⎿ {t.mountedLine} · {PACK.nodes.map(id => `[[${id}]]`).join(" ")}</div><div style={{ color: palette.mutedOnNavy }}>⎿ {t.cacheLine}</div></> },
      { phase: 5, content: <>● {t.attempt3}<div style={{ background: palette.navyPanel, padding: 12, borderRadius: 8 }}>{SESSION.diff.map(item => <div key={item.file}>{item.file}<br /><span style={{ color: palette.mint }}>{item.line}</span></div>)}</div></> },
      { phase: 6, content: <span style={{ color: palette.mint }}>⎿ ✓ {t.done}<div style={{ color: "#7E97B3", paddingLeft: 36 }}>{t.cite}</div></span> },
      ...(imported ? [{ phase: 6 as const, content: <><div style={{ marginTop: 10 }}><span style={{ color: palette.cyan }}>$</span> gbrainx import {PACK.slug} --to ~/brain</div><div style={{ color: palette.mint }}>⎿ {t.importLine}</div></> }] : []),
    ],
    budget: phase >= 3 ? SESSION.budget.after : SESSION.budget.before,
    budgetLimit: SESSION.budget.before,
    loadedPack: phase >= 4 ? PACK.title : t.none,
  };
}
