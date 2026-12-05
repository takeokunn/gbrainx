import { AGENT, PACK, type DemoView } from "./model";
import { agentVM, diffLines, treeNodes } from "./agent/view-model";

const CSS = `
.av-mono{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace}
.av-panel{background:#111113;border:1px solid #1F1F22;border-radius:12px}
.av-spin{animation:av-spin .9s linear infinite}
.av-blink{animation:av-blink 1.2s ease-in-out infinite}
.av-fadein{animation:av-fade .35s ease-out both}
@keyframes av-spin{to{transform:rotate(360deg)}}
@keyframes av-blink{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes av-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.av-btn{font-family:inherit}
.av-btn:focus-visible{outline:2px solid #EDEDED;outline-offset:2px}
.av-btn-solid:not(:disabled):hover{background:#D4D4D6}
`;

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
            borderRadius: 8,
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
          <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.budget}</span>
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
          <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.royalty}</span>
          <span className="av-mono" style={{ fontSize: 15, color: vm.royaltyColor }}>
            {vm.royalty}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <section
          className="av-panel"
          style={{ flex: "35 1 360px", minWidth: 0, padding: 20, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Claude Code</span>
            <span className="av-mono" style={{ fontSize: 12, color: "#8F8F94" }}>
              {AGENT.command}
            </span>
          </div>
          <AttemptRow label={t.attempt1} error={AGENT.error} />
          <AttemptRow label={t.attempt2} error={AGENT.error} tag={t.loop} />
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
                    border: "2px solid #3A3A40",
                    borderTopColor: "#EDEDED",
                    borderRadius: 999,
                  }}
                />
              )}
              {a3.done && <span style={{ color: "#3DDC97" }}>✓</span>}
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
                <span style={{ color: "#EDEDED" }}>{t.attempt3}</span>
                <span style={{ color: a3.msgColor }}>{a3.msg}</span>
              </div>
              {a3.done && <span style={{ color: "#3DDC97" }}>{a3.seconds}</span>}
            </div>
          )}
        </section>

        <section
          className="av-panel"
          style={{ flex: "30 1 300px", minWidth: 0, padding: 22, display: "flex", flexDirection: "column", gap: 16 }}
        >
          <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.matched}</span>
          <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>{PACK.title}</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span className="av-mono" style={{ fontSize: 36, fontWeight: 500, letterSpacing: "-0.02em" }}>
              {PACK.confidence}
            </span>
            <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.predicted}</span>
          </div>
          <div style={{ height: 3, borderRadius: 3, background: "#232326" }}>
            <div style={{ width: PACK.confidence, height: "100%", borderRadius: 3, background: "#EDEDED" }} />
          </div>
          <div className="av-mono" style={{ fontSize: 12, lineHeight: 1.9, color: "#A9A9AE" }}>
            <div>
              <span style={{ color: "#3DDC97" }}>✓</span> {t.badgeVerified}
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
              borderRadius: 10,
              cursor: vm.buyDisabled ? "default" : "pointer",
              minHeight: 50,
            }}
          >
            {vm.buyLabel}
          </button>
          {vm.mount && (
            <span
              className="av-mono av-fadein"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "#A9A9AE" }}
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
              alignSelf: "flex-start",
              border: 0,
              background: "transparent",
              color: "#8F8F94",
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
                borderTop: "1px solid #1F1F22",
                paddingTop: 14,
                fontSize: 12.5,
                lineHeight: 1.9,
                color: "#A9A9AE",
              }}
            >
              {diffLines().map((line) => (
                <div key={line.text}>
                  <span style={{ color: "#3DDC97" }}>{line.sign}</span>
                  {line.text}
                </div>
              ))}
              <div style={{ color: "#7C7C81" }}>{t.cite}</div>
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
        background: "#161618",
        fontSize: 12.5,
      }}
    >
      <span style={{ color: "#FF6B6B" }}>✗</span>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto" }}>
        <span style={{ color: "#EDEDED" }}>{label}</span>
        <span style={{ color: "#8F8F94" }}>{error}</span>
      </div>
      {tag && <span style={{ color: "#E5B85C" }}>{tag}</span>}
    </div>
  );
}
