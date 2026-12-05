import { PACK, SESSION, type DemoView } from "./model";
import { palette } from "./palette";

export function AgentView({ view }: { view: DemoView }) {
  const { state, t, actions } = view;
  const phase = state.tPhase;
  const running = phase > 0 && phase < 6;
  const button = { border: 0, borderRadius: 999, padding: "12px 20px", cursor: "pointer", fontWeight: 600 } as const;
  return <section style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 24px 48px" }}>
    <style>{`@keyframes demo-cursor { 50% { opacity: 0; } }`}</style><p style={{ color: palette.muted, fontSize: 14 }}>{phase === 6 ? t.hintSolved : t.hintStuck}</p>
    <div style={{ background: palette.navy, color: palette.textOnNavy, borderRadius: 16, overflow: "hidden", fontFamily: '"JetBrains Mono", monospace', fontSize: 13, lineHeight: 1.9 }}>
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${palette.navyBorder}` }}>● ● ● <span style={{ marginLeft: 16 }}>{t.termTitle}</span></div>
      <div style={{ padding: "22px 24px", overflowWrap: "anywhere" }}>
        <div>› {t.prompt}</div>
        <div>● {t.attempt1}</div><div style={{ color: palette.redOnNavy }}>⎿ ✗ {t.fail} · order #1042 · 2 charges</div>
        <div>● {t.attempt2}</div><div style={{ color: palette.redOnNavy }}>⎿ ✗ {t.fail} · order #1042 · 2 charges <span style={{ color: palette.yellow }}>↻ {t.loop}</span></div>
        {phase >= 1 && <div data-t-phase="1">● {t.think}<div style={{ color: palette.cyan }}>gbrainx.search("{SESSION.searchQuery}")</div></div>}
        {phase >= 2 && <div data-t-phase="2">⎿ {PACK.title} · {PACK.price} · <span style={{ color: palette.mint }}>{t.evalPass}</span> · {t.secrets0}</div>}
        {phase >= 3 && <div data-t-phase="3"><span style={{ color: palette.cyan }}>gbrainx.buy("{PACK.slug}")</span><div>⎿ {t.autoBuy} · {SESSION.budget.before} → {SESSION.budget.after}</div></div>}
        {phase >= 4 && <div data-t-phase="4"><span style={{ color: palette.cyan }}>gbrainx.load("{PACK.slug}")</span><div>⎿ {t.mountedLine} · {PACK.nodes.map(id => `[[${id}]]`).join(" ")}</div></div>}
        {phase >= 5 && <div data-t-phase="5">● {t.attempt3}<div style={{ background: palette.navyPanel, padding: 12, borderRadius: 8 }}>{SESSION.diff.map(item => <div key={item.file}>{item.file}<br /><span style={{ color: palette.mint }}>{item.line}</span></div>)}</div></div>}
        {phase >= 6 && <div data-t-phase="6" style={{ color: palette.mint }}>⎿ ✓ {t.done}<div>{t.cite}</div></div>}
        {running && <span aria-hidden="true" style={{ animation: "demo-cursor 1s steps(1) infinite" }}>▍</span>}
      </div>
      <div style={{ padding: "12px 24px", borderTop: `1px solid ${palette.navyBorder}`, display: "flex", gap: 24, flexWrap: "wrap" }}><span>{t.budget} {phase >= 3 ? SESSION.budget.after : SESSION.budget.before} / {SESSION.budget.before}</span><span>{t.statusMounted} · {phase >= 4 ? PACK.title : t.none}</span></div>
    </div>
    <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap", alignItems: "center" }}>
      <button type="button" onClick={actions.play} disabled={running} style={{ ...button, background: phase === 6 ? palette.white : palette.navy, color: phase === 6 ? palette.navy : palette.white }}>{running ? t.playing : phase === 6 ? t.replay : t.play}</button>
      {phase === 6 && <button type="button" onClick={() => actions.setView("earnings")} style={{ ...button, background: palette.navy, color: palette.white }}>{t.toEarn}</button>}
      <button type="button" onClick={actions.resetAgent} style={{ ...button, marginLeft: "auto", background: "transparent", color: palette.muted }}>{t.resetAgent}</button>
    </div>
  </section>;
}
