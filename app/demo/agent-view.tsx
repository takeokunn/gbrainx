import { palette } from "./palette";
import { AGENT, PACK, type AgentPhase, type DemoView } from "./model";
import { agentVM, diffLines, treeNodes } from "./agent/view-model";

const CSS = `
.av-mono{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace}
.av-panel{background:${palette.white};border:1px solid ${palette.border};border-radius:12px}
.av-spin{animation:av-spin .9s linear infinite}
.av-blink{animation:av-blink 1.2s ease-in-out infinite}
.av-fadein{animation:av-fade .35s ease-out both}
@keyframes av-spin{to{transform:rotate(360deg)}}
@keyframes av-blink{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes av-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.av-btn{font-family:inherit}
.av-btn:focus-visible{outline:2px solid ${palette.navy};outline-offset:2px}
.av-btn-solid:not(:disabled):hover{background:${palette.blue}}
`;

function Robot({ phase, label }: { phase: AgentPhase; label: string }) {
  const light = phase === "stuck" ? palette.robotRed : phase === "solved" ? palette.greenLight : palette.cyan;
  const cartridge = phase === "stuck" ? 0 : phase === "mounting" ? 0.5 : 1;
  return (
    <svg width="120" height="120" viewBox="0 -10 200 210" role="img" aria-label={label}>
      <rect x="68" y="40" width="64" height="10" rx="3" fill={palette.navyRaised} stroke={palette.navy} strokeWidth="3" />
      <g opacity={cartridge}>
        <rect x="74" y="12" width="52" height="30" rx="5" fill={palette.white} stroke={palette.navy} strokeWidth="3" />
        <path d="M100 18c-8-5-14 1-10 6-6 4 0 10 5 8l5 3 5-3c5 2 11-4 5-8 4-5-2-11-10-6v17" fill="none" stroke={palette.blue} strokeWidth="2" />
      </g>
      <rect x="48" y="50" width="104" height="62" rx="8" fill={palette.blue} stroke={palette.navy} strokeWidth="3" />
      <rect x="60" y="68" width="80" height="20" rx="4" fill={palette.navy} />
      <rect x="66" y="75" width="68" height="6" rx="2" fill={light} />
      <rect x="90" y="112" width="20" height="8" fill={palette.navyRaised} />
      <rect x="54" y="120" width="92" height="66" rx="8" fill={palette.blue} stroke={palette.navy} strokeWidth="3" />
      <rect x="68" y="134" width="64" height="24" rx="3" fill={palette.navyRaised} />
      <rect x="74" y="141" width="10" height="10" rx="2" fill={light} />
      <rect x="88" y="143" width="36" height="3" rx="1.5" fill={palette.robotDetail} />
      <rect x="88" y="149" width="24" height="3" rx="1.5" fill={palette.robotDetail} />
      <rect x="32" y="124" width="16" height="50" rx="4" fill={palette.navyRaised} stroke={palette.navy} strokeWidth="3" />
      <rect x="152" y="124" width="16" height="50" rx="4" fill={palette.navyRaised} stroke={palette.navy} strokeWidth="3" />
    </svg>
  );
}

export function AgentView({ view }: { view: DemoView }) {
  const { t, actions } = view;
  const vm = agentVM(view.state.aPhase, t);
  const a3 = vm.attempt3;
  return (
    <section
      style={{
        padding: "28px 24px 48px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >
      <style>{CSS}</style>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <span
          role="status"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            fontSize: 16,
            fontWeight: 600,
            padding: "8px 14px",
            borderRadius: 999,
            background: vm.status.bg,
            color: vm.status.fg,
            border: `1px solid ${vm.status.bd}`,
          }}
        >
          <span
            className={vm.status.blink ? "av-blink" : undefined}
            style={{ width: 8, height: 8, borderRadius: 999, background: vm.status.dot }}
          />
          {vm.status.text}
        </span>
        <div style={{ flex: "1 1 auto" }} />
        <div
          className="av-panel"
          style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderRadius: 8 }}
        >
          <span style={{ fontSize: 12, color: palette.muted }}>{t.budget}</span>
          <span
            className="av-mono"
            style={{
              fontSize: 15,
              color: vm.budgetFromColor,
              textDecoration: vm.budgetStrike ? "line-through" : "none",
            }}
          >
            {AGENT.budgetBefore}
          </span>
          {vm.paid && (
            <span className="av-mono av-fadein" style={{ fontSize: 15 }}>
              → {vm.budgetAfter}
            </span>
          )}
        </div>
        <div
          className="av-panel"
          style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderRadius: 8 }}
        >
          <span style={{ fontSize: 12, color: palette.muted }}>{t.royalty}</span>
          <span className="av-mono" style={{ fontSize: 15, color: vm.royaltyColor }}>
            {vm.royalty}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <section
          className="av-panel"
          style={{ flex: "35 1 360px", minWidth: 0, padding: 20, display: "flex", flexDirection: "column", gap: 10, background: palette.navy, color: palette.white }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Claude Code</span>
            <span className="av-mono" style={{ fontSize: 12, color: palette.muted }}>
              {t.task}
            </span>
          </div>
          <AttemptRow label={t.attempt1} error={AGENT.symptom} />
          <AttemptRow label={t.attempt2} error={AGENT.symptom} tag={t.loop} />
          {a3 && (
            <div
              className="av-mono av-fadein"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: 12,
                borderRadius: 8,
                background: a3.bg,
                fontSize: 12.5,
              }}
            >
              {a3.running && (
                <span
                  className="av-spin"
                  style={{
                    width: 10,
                    height: 10,
                    border: `2px solid ${palette.borderStrong}`,
                    borderTopColor: palette.navy,
                    borderRadius: 999,
                  }}
                />
              )}
              {a3.done && <span style={{ color: palette.greenText }}>✓</span>}
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
                <span style={{ color: palette.white }}>{t.attempt3}</span>
                <span style={{ color: a3.msgColor }}>{a3.msg}</span>
              </div>
            </div>
          )}
        </section>

        <section
          className="av-panel"
          style={{ flex: "30 1 300px", minWidth: 0, padding: 22, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}
        >
          <span style={{ fontSize: 12, color: palette.muted }}>{t.matched}</span>
          <Robot phase={view.state.aPhase} label={t.robotLabel} />
          <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{PACK.title}</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span className="av-mono" style={{ fontSize: 36, fontWeight: 500, letterSpacing: "-0.02em" }}>
              {PACK.confidence}
            </span>
            <span style={{ fontSize: 12, color: palette.muted }}>{t.predicted}</span>
          </div>
          <div style={{ height: 3, borderRadius: 3, background: palette.bluePale }}>
            <div style={{ width: PACK.confidence, height: "100%", borderRadius: 3, background: palette.navy }} />
          </div>
          <div className="av-mono" style={{ fontSize: 12, lineHeight: 1.9, color: palette.muted }}>
            <div>
              <span style={{ color: palette.greenText }}>✓</span> {t.badgeVerified}
            </div>
            <div>{t.packLift}</div>
            <div>{t.packScrub}</div>
          </div>
          <button
            type="button"
            className="av-btn av-btn-solid"
            onClick={actions.buy}
            disabled={vm.buyDisabled}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: 0,
              background: vm.buyBg,
              color: vm.buyFg,
              fontSize: 15,
              fontWeight: 600,
              padding: "0 16px",
              borderRadius: 999,
              cursor: vm.buyDisabled ? "default" : "pointer",
              minHeight: 50,
            }}
          >
            {vm.buyLabel}
          </button>
          {vm.mount && (
            <span
              className="av-mono av-fadein"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: palette.muted }}
            >
              <span style={{ width: 6, height: 6, borderRadius: 999, background: vm.mount.color }} />
              gbrain mount · {vm.mount.text}
            </span>
          )}
          <button
            type="button"
            className="av-btn"
            onClick={actions.resetAgent}
            style={{
            alignSelf: "center",
              border: 0,
              background: "transparent",
              color: palette.muted,
              fontSize: 13,
              cursor: "pointer",
              minHeight: 36,
              padding: 0,
              textDecoration: "underline",
            }}
          >
            {t.resetAgent}
          </button>
        </section>

        <section
          className="av-panel"
          style={{ flex: "35 1 340px", minWidth: 0, padding: 22, display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t.mountedTitle}</h3>
            <span style={{ fontSize: 12, color: vm.graphTagColor }}>{vm.graphTag}</span>
          </div>
          <div
            className="av-mono"
            style={{ fontSize: 13, lineHeight: 2.1, color: vm.graphColor, transition: "color 300ms" }}
          >
            {treeNodes().map((node) => (
              <div key={node.label} style={node.indent ? { paddingLeft: node.indent } : undefined}>
                {node.label}
              </div>
            ))}
          </div>
          {vm.mounted && (
            <div
              className="av-mono av-fadein"
              style={{
                background: palette.navy,
                borderRadius: 14,
                padding: "14px 16px",
                fontSize: 12.5,
                lineHeight: 1.9,
                color: palette.textOnNavy,
              }}
            >
              {diffLines().map((line) => (
                <div key={line.text}>
                  <span style={{ color: palette.greenText }}>{line.sign}</span>
                  {line.text}
                </div>
              ))}
              <div style={{ color: palette.mutedLight }}>{t.cite}</div>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function AttemptRow({ label, error, tag }: { label: string; error: string; tag?: string }) {
  return (
    <div
      className="av-mono"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 8,
        background: palette.navyPanel,
        fontSize: 12.5,
      }}
    >
      <span style={{ color: palette.redOnNavy }}>✗</span>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
        <span style={{ color: palette.white }}>{label}</span>
        <span style={{ color: palette.mutedOnNavy }}>{error}</span>
      </div>
      {tag && <span style={{ color: palette.yellow }}>↻ {tag}</span>}
    </div>
  );
}
