import type { DemoView } from "./model";
import type { TerminalData } from "./terminal-data";
import { palette } from "./palette";

export function AgentView({ view, data }: { view: DemoView; data: TerminalData }) {
  const { state, t, actions } = view;
  const phase = state.tPhase;
  const running = phase > 0 && phase < 6;
  const button = { border: 0, borderRadius: 999, padding: "12px 20px", cursor: "pointer", fontWeight: 600 } as const;
  return <section style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 24px 48px" }}>
    <style>{`@keyframes demo-cursor { 50% { opacity: 0; } }`}</style><p style={{ color: palette.muted, fontSize: 14 }}>{phase === 6 ? t.hintSolved : t.hintStuck}</p>
    <div style={{ background: palette.navy, color: palette.textOnNavy, borderRadius: 16, overflow: "hidden", fontFamily: '"JetBrains Mono", monospace', fontSize: 13, lineHeight: 1.9 }}>
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${palette.navyBorder}` }}>● ● ● <span style={{ marginLeft: 16 }}>{t.termTitle}</span></div>
      <div style={{ padding: "22px 24px", overflowWrap: "anywhere" }}>
        {data.rows.filter(row => row.phase <= phase).map((row, index) => (
          <div key={index} data-t-phase={row.phase || undefined}>{row.content}</div>
        ))}
        {running && <span aria-hidden="true" style={{ animation: "demo-cursor 1s steps(1) infinite" }}>▍</span>}
      </div>
      <div style={{ padding: "12px 24px", borderTop: `1px solid ${palette.navyBorder}`, display: "flex", gap: 24, flexWrap: "wrap" }}><span>{t.budget} {data.budget} / {data.budgetLimit}</span><span>{t.statusMounted} · {data.loadedPack}</span></div>
    </div>
    <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap", alignItems: "center" }}>
      <button type="button" onClick={actions.play} disabled={running} style={{ ...button, background: phase === 6 ? palette.white : palette.navy, color: phase === 6 ? palette.navy : palette.white }}>{running ? t.playing : phase === 6 ? t.replay : t.play}</button>
      {phase === 6 && <button type="button" onClick={() => actions.setView("earnings")} style={{ ...button, background: palette.navy, color: palette.white }}>{t.toEarn}</button>}
      <button type="button" onClick={actions.resetAgent} style={{ ...button, marginLeft: "auto", background: "transparent", color: palette.muted }}>{t.resetAgent}</button>
    </div>
  </section>;
}
