import { palette } from "./palette";
import type { DemoView, Lang, View } from "./model";
import type { Dict } from "./i18n";

type AppHeader = { view: View; lang: Lang; current: number; setLang: (lang: Lang) => void; restart: () => void; resetDisabled: boolean; undo?: () => void; undoLabel: string; restartLabel: string };
export function Header(props: { view: DemoView } | { app: AppHeader; t: Dict }) {
  const demo = "view" in props ? props.view : undefined;
  const app = "app" in props ? props.app : undefined;
  const state = demo?.state ?? app!;
  const t = demo?.t ?? ("t" in props ? props.t : undefined)!;
  const actions = demo?.actions ?? app!;
  const current = demo ? (demo.state.earnSeen ? 4 : demo.state.tPhase >= 6 ? 3 : demo.state.published ? 2 : demo.state.fPhase === 5 ? 1 : 0) : app!.current;
  const tabStyle = (selected: boolean) => ({
    border: 0, cursor: "pointer", padding: "7px 16px", borderRadius: 999,
    fontSize: 13, fontWeight: 600, minHeight: 36,
    background: selected ? palette.white : "transparent", color: selected ? palette.navy : palette.textOnNavy,
  });
  const langStyle = (selected: boolean) => ({
    border: 0, cursor: "pointer", minWidth: 44, minHeight: 34, fontSize: 12,
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    background: selected ? palette.white : "transparent", color: selected ? palette.navy : palette.textOnNavy,
  });

  return (
    <header style={{ background: palette.navy, color: palette.white }}>
      <style>{`.demo-tab{white-space:nowrap}@media(max-width:640px){.demo-hdrtag{display:none}.demo-tab{padding:7px 10px!important;font-size:12px!important}}`}</style>
      <div style={{ maxWidth: 1320, margin: "0 auto", padding: "12px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <a href={state.lang === "ja" ? "/?lang=ja" : "/"} style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "inherit", textDecoration: "none" }}>
          <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill={palette.white} />
            <circle cx="9" cy="9" r="2.6" fill={palette.navy} />
            <circle cx="19" cy="14" r="2.6" fill={palette.navy} />
            <circle cx="9" cy="19" r="2.6" fill={palette.navy} />
            <path d="M9 9L19 14L9 19" stroke={palette.navy} strokeWidth="1.6" fill="none" strokeLinejoin="round" />
          </svg>
          <span style={{ fontWeight: 600, fontSize: 16 }}>GbrainX</span>
          </a>
          <span className="demo-hdrtag" style={{ fontSize: 12, color: palette.headerAccent, border: `1px solid ${palette.navyBorder}`, borderRadius: 999, padding: "2px 10px" }}>{t.ext}</span>
        </div>
        <nav aria-label={t.viewsLabel} style={{ display: "flex", gap: 4, padding: 4, background: palette.navyRaised, borderRadius: 999 }}>
          {([['factory', t.tabFactory], ['agent', t.tabAgent], ['earnings', t.tabEarn]] as const).map(([id, label]) => app
            ? <span key={id} className="demo-tab" aria-current={state.view === id ? "step" : undefined} style={{ ...tabStyle(state.view === id), cursor: "default", display: "inline-flex", alignItems: "center", boxSizing: "border-box" }}>{label}</span>
            : <button key={id} className="demo-tab" type="button" onClick={() => demo!.actions.setView(id)} aria-pressed={state.view === id} style={tabStyle(state.view === id)}>{label}</button>)}
        </nav>
        <div style={{ flex: "1 1 auto" }} />
        <div role="img" aria-label={t.progressLabel} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {t.steps.map((label, index) => (
            <span key={label} title={label} style={{ width: index === current ? 24 : 6, height: 6, borderRadius: 999, background: index < current ? palette.mint : index === current ? palette.white : palette.navyBorder, transition: "all 300ms" }} />
          ))}
        </div>
        <div role="group" aria-label={t.language} style={{ display: "flex", border: `1px solid ${palette.navyBorder}`, borderRadius: 999, overflow: "hidden" }}>
          <button type="button" onClick={() => actions.setLang("en")} aria-pressed={state.lang === "en"} style={langStyle(state.lang === "en")}>EN</button>
          <button type="button" onClick={() => actions.setLang("ja")} aria-pressed={state.lang === "ja"} style={{ ...langStyle(state.lang === "ja"), borderLeft: `1px solid ${palette.navyBorder}` }}>JA</button>
        </div>
        <button type="button" onClick={() => actions.restart()} disabled={app?.resetDisabled} aria-label={app ? app.restartLabel : t.restart} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, border: `1px solid ${palette.navyBorder}`, background: "transparent", color: palette.textOnNavy, borderRadius: 8, cursor: "pointer" }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
        {app?.undo && <button type="button" onClick={app.undo}>{app.undoLabel}</button>}
      </div>
    </header>
  );
}
