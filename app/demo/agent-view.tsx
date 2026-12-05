import type { DemoView } from "./model";
import type { TerminalData } from "./terminal-data";
import { palette } from "./palette";

export function AgentView({ view, data }: { view: DemoView; data: TerminalData }) {
  const { state, t, actions } = view;
  const phase = state.tPhase;
  const running = phase > 0 && phase < 6;
  const button = { border: 0, borderRadius: 999, padding: "12px 20px", cursor: "pointer", fontWeight: 600 } as const;
  return <section className="demo-agent" style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 24px 48px" }}>
    <style>{`@keyframes demo-cursor { 50% { opacity: 0; } } @media(max-width:640px){.demo-agent{padding-left:14px!important;padding-right:14px!important}.demo-term{font-size:11.5px!important;line-height:1.7!important}.demo-term-body{padding:16px 14px!important}}`}</style>
    <div className="demo-term" style={{ background: palette.navy, color: palette.textOnNavy, borderRadius: 16, overflow: "hidden", fontFamily: '"JetBrains Mono", monospace', fontSize: 13, lineHeight: 1.9 }}>
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${palette.navyBorder}` }}>● ● ● <span style={{ marginLeft: 16 }}>{t.termTitle}</span></div>
      <div className="demo-term-body" style={{ padding: "22px 24px", overflowWrap: "anywhere" }}>
        {data.rows.filter(row => row.phase <= phase).map((row, index) => (
          <div key={index} data-t-phase={row.phase || undefined} style={state.imported && index === data.rows.length - 1 ? { marginTop: 16, padding: "12px 14px", border: `1px solid ${palette.mint}`, borderRadius: 8, background: palette.navyPanel, fontWeight: 700 } : undefined}>{row.content}</div>
        ))}
        {running && <span aria-hidden="true" style={{ animation: "demo-cursor 1s steps(1) infinite" }}>▍</span>}
      </div>
      <div style={{ padding: "12px 24px", borderTop: `1px solid ${palette.navyBorder}`, display: "flex", gap: 24, flexWrap: "wrap" }}><span>{t.budget} {data.budget} / {data.budgetLimit}</span><span>{t.statusMounted} · {data.loadedPack}</span></div>
    </div>
    <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap", alignItems: "center" }}>
      {phase === 6 && <button type="button" onClick={() => actions.setView("earnings")} style={{ ...button, background: palette.navy, color: palette.white }}>{t.toEarn}</button>}
      <button type="button" onClick={actions.play} disabled={running} style={{ ...button, background: phase === 6 ? palette.white : palette.navy, color: phase === 6 ? palette.navy : palette.white }}>{running ? t.playing : phase === 6 ? t.replay : t.play}</button>
      {phase === 6 && <button type="button" onClick={actions.importPack} disabled={state.imported} style={{ ...button, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 50, border: `1.5px solid ${palette.navy}`, background: palette.white, color: palette.navy, opacity: state.imported ? 0.6 : 1 }}>
        <svg width="16" height="16" viewBox="72 36 56 56" aria-hidden="true">
          <g transform="translate(100 62) scale(0.9) translate(-100 -62)"><path d="M100 40 c-10 0 -22 2 -24 12 c-10 2 -14 14 -8 22 c-4 10 4 20 14 18 c4 6 12 6 18 2 M100 40 c10 0 22 2 24 12 c10 2 14 14 8 22 c4 10 -4 20 -14 18 c-4 6 -12 6 -18 2 M100 40 v56" fill="none" stroke={palette.navy} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>
          <path d="M89.2 56.6L100 62l-7.2 9M109 54.8L100 62l10.8 7.2M89.2 56.6l3.6 14.4M109 54.8l1.8 14.4" fill="none" stroke={palette.navy} strokeWidth="1.26" opacity="0.7" />
          {[[89.2, 56.6], [92.8, 71], [109, 54.8], [110.8, 69.2], [100, 62]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.34" fill={palette.navy} />)}
        </svg>
        {state.imported ? t.importDone : t.importBtn}
      </button>}
      <button type="button" onClick={actions.resetAgent} style={{ ...button, marginLeft: "auto", background: "transparent", color: palette.muted }}>{t.resetAgent}</button>
    </div>
  </section>;
}
