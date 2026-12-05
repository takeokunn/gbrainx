import type { DemoView } from "./model";

export function Header({ view }: { view: DemoView }) {
  const { state, t, actions } = view;
  const current = state.aPhase === "solved" ? 4 : state.aPhase !== "stuck" ? 3 : state.published ? 2 : state.fPhase === 5 ? 1 : 0;
  const tabStyle = (selected: boolean) => ({
    border: 0, cursor: "pointer", padding: "7px 14px", borderRadius: 7,
    fontSize: 13, fontWeight: 600, minHeight: 36,
    background: selected ? "#EDEDED" : "transparent", color: selected ? "#0B0B0C" : "#8F8F94",
  });
  const langStyle = (selected: boolean) => ({
    border: 0, cursor: "pointer", minWidth: 44, minHeight: 34, fontSize: 12,
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    background: selected ? "#EDEDED" : "transparent", color: selected ? "#0B0B0C" : "#8F8F94",
  });

  return (
    <header style={{ borderBottom: "1px solid #1F1F22" }}>
      <div style={{ maxWidth: 1320, margin: "0 auto", padding: "12px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="#EDEDED" />
            <circle cx="9" cy="9" r="2.6" fill="#0B0B0C" />
            <circle cx="19" cy="14" r="2.6" fill="#0B0B0C" />
            <circle cx="9" cy="19" r="2.6" fill="#0B0B0C" />
            <path d="M9 9L19 14L9 19" stroke="#0B0B0C" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
          </svg>
          <span style={{ fontWeight: 600, fontSize: 16 }}>GbrainX</span>
        </div>
        <nav aria-label={t.viewsLabel} style={{ display: "flex", gap: 2, padding: 3, border: "1px solid #1F1F22", borderRadius: 10 }}>
          <button type="button" onClick={() => actions.setView("factory")} aria-pressed={state.view === "factory"} style={tabStyle(state.view === "factory")}>{t.tabFactory}</button>
          <button type="button" onClick={() => actions.setView("agent")} aria-pressed={state.view === "agent"} style={tabStyle(state.view === "agent")}>{t.tabAgent}</button>
        </nav>
        <div style={{ flex: "1 1 auto" }} />
        <div role="img" aria-label={t.progressLabel} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {t.steps.map((label, index) => (
            <span key={label} title={label} style={{ width: index === current ? 24 : 6, height: 6, borderRadius: 999, background: index < current ? "#3DDC97" : index === current ? "#EDEDED" : "#2A2A2E", transition: "all 300ms" }} />
          ))}
        </div>
        <div role="group" aria-label="JA / EN" style={{ display: "flex", border: "1px solid #2A2A2E", borderRadius: 8, overflow: "hidden" }}>
          <button type="button" onClick={() => actions.setLang("ja")} aria-pressed={state.lang === "ja"} style={langStyle(state.lang === "ja")}>JA</button>
          <button type="button" onClick={() => actions.setLang("en")} aria-pressed={state.lang === "en"} style={{ ...langStyle(state.lang === "en"), borderLeft: "1px solid #2A2A2E" }}>EN</button>
        </div>
        <button type="button" onClick={() => actions.restart()} aria-label={t.restart} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, border: "1px solid #2A2A2E", background: "transparent", color: "#A9A9AE", borderRadius: 8, cursor: "pointer" }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>
    </header>
  );
}
