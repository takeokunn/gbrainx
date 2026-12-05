import type { DemoView } from "./model";
import type { TerminalData } from "./terminal-data";
import { palette } from "./palette";
import type { ReactNode } from "react";

export function TerminalShell({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return <div className="demo-term" style={{ background: palette.navy, color: palette.textOnNavy, borderRadius: 16, overflow: "hidden", fontFamily: '"JetBrains Mono", monospace', fontSize: 13, lineHeight: 1.9 }}>
    <div style={{ padding: "12px 20px", borderBottom: `1px solid ${palette.navyBorder}` }}><span aria-hidden="true" style={{ display: "inline-flex", gap: 6 }}>{[0, 1, 2].map(i => <span key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: palette.muted }} />)}</span><span style={{ marginLeft: 10, fontSize: 12, color: "#7E97B3" }}>{title}</span></div>
    <div className="demo-term-body" aria-live="polite" style={{ padding: "20px 24px 22px", minHeight: 470, overflowWrap: "anywhere" }}>{children}</div>
    {footer && <div style={{ padding: "12px 24px", borderTop: `1px solid ${palette.navyBorder}`, display: "flex", gap: 24, flexWrap: "wrap" }}>{footer}</div>}
  </div>;
}

// The app drives the same screen with its own session: its own primary action, extra secondary buttons and reset label.
export type AgentSlots = {
  primary?: { label: ReactNode; disabled: boolean; hidden?: boolean; onClick: () => void };
  extra?: ReactNode;
  resetLabel?: string;
};

export function AgentView({ view, data, slots = {} }: { view: DemoView; data: TerminalData; slots?: AgentSlots }) {
  const { state, t, actions } = view;
  const phase = state.tPhase;
  const running = phase > 0 && phase < 6;
  const button = { border: 0, borderRadius: 999, padding: "0 26px", minHeight: 50, cursor: "pointer", fontSize: 15, fontWeight: 700 } as const;
  return <section className="demo-agent" style={{ maxWidth: 1000, margin: "0 auto", padding: "30px 24px 48px" }}>
    <style>{`@keyframes demo-cursor { 50% { opacity: 0; } } @media(max-width:640px){.demo-agent{padding-left:14px!important;padding-right:14px!important}.demo-term{font-size:11.5px!important;line-height:1.7!important}.demo-term-body{padding:16px 14px!important}}`}</style>
    <TerminalShell title={t.termTitle} footer={<><span>{t.budget} {data.budget} / {data.budgetLimit}</span><span>{t.statusMounted} · {data.loadedPack}</span></>}>
        {data.rows.filter(row => row.phase <= phase).map((row, index) => (
          <div key={index} data-t-phase={row.phase || undefined}>{row.content}</div>
        ))}
        {running && <span aria-hidden="true" style={{ animation: "demo-cursor 1s steps(1) infinite" }}>▍</span>}
    </TerminalShell>
    <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap", alignItems: "center" }}>
      {!slots.primary?.hidden && <button type="button" onClick={slots.primary?.onClick ?? actions.play} disabled={slots.primary ? slots.primary.disabled : running} style={{ ...button, border: `1.5px solid ${palette.navy}`, opacity: (slots.primary ? slots.primary.disabled : running) ? 0.6 : 1, background: phase === 6 ? palette.white : palette.navy, color: phase === 6 ? palette.navy : palette.white }}>{slots.primary?.label ?? (running ? t.playing : phase === 6 ? t.replay : t.play)}</button>}
      {phase === 6 && <button type="button" onClick={() => actions.setView("earnings")} style={{ ...button, display: "inline-flex", alignItems: "center", gap: 8, background: palette.navy, color: palette.white }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2" /></svg>{t.toEarn} →</button>}
      {phase === 6 && <button type="button" onClick={actions.importPack} disabled={state.imported} style={{ ...button, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 50, border: `1.5px solid ${palette.navy}`, background: palette.white, color: palette.navy, opacity: state.imported ? 0.6 : 1 }}>
        <svg width="16" height="16" viewBox="72 36 56 56" aria-hidden="true">
          <g transform="translate(100 62) scale(0.9) translate(-100 -62)"><path d="M100 40 c-10 0 -22 2 -24 12 c-10 2 -14 14 -8 22 c-4 10 4 20 14 18 c4 6 12 6 18 2 M100 40 c10 0 22 2 24 12 c10 2 14 14 8 22 c4 10 -4 20 -14 18 c-4 6 -12 6 -18 2 M100 40 v56" fill="none" stroke={palette.navy} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>
          <path d="M89.2 56.6L100 62l-7.2 9M109 54.8L100 62l10.8 7.2M89.2 56.6l3.6 14.4M109 54.8l1.8 14.4" fill="none" stroke={palette.navy} strokeWidth="1.26" opacity="0.7" />
          {[[89.2, 56.6], [92.8, 71], [109, 54.8], [110.8, 69.2], [100, 62]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.34" fill={palette.navy} />)}
        </svg>
        {state.imported ? t.importDone : t.importBtn}
      </button>}
      {phase === 6 && slots.extra}
      <button type="button" onClick={actions.resetAgent} style={{ border: 0, marginLeft: "auto", minHeight: 36, background: "transparent", color: palette.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>{slots.resetLabel ?? t.resetAgent}</button>
    </div>
  </section>;
}
