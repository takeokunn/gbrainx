import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { getLpDict, type LpLang } from "./i18n";

const MONO = "'JetBrains Mono', ui-monospace, monospace";
const demoUrl = (lang: LpLang) => lang === "en" ? "/demo?lang=en" : "/demo";

const STYLES = `
body{margin:0;background:#0B0B0C}
.lp-mono{font-family:${MONO}}
.lp-wrap{max-width:1160px;margin:0 auto;padding:0 32px}
.lp-nav{display:flex;gap:28px}
.lp-head{display:flex;align-items:center;gap:32px;height:60px}
.lp-nav a{color:#8F8F94;text-decoration:none;font-size:14px}
.lp-nav a:hover{color:#EDEDED}
.lp-btn,.lp-lang button{transition:background .12s ease,color .12s ease,border-color .12s ease}
.lp-solid:hover{background:#D4D4D6}
.lp-line:hover{border-color:#5A5A60}
.lp-lang button{border:0;cursor:pointer;min-width:44px;min-height:34px;font-size:12px}
.lp-grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.lp-grid-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:48px}
.lp-grid-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));border-top:1px solid #1F1F22;border-bottom:1px solid #1F1F22}
.lp-grid-safe{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:48px}
.lp-frame-cols{display:flex;flex-wrap:wrap}
.lp-frame-cols>div{min-width:0}
@media (max-width:640px){
.lp-nav{display:none}
.lp-head{gap:12px;flex-wrap:wrap;height:auto}.lp-lang{flex-shrink:0}
.lp-wrap{padding:0 20px}.lp-head{padding-top:12px;padding-bottom:12px}
.lp-grid3,.lp-grid-how,.lp-grid-nums,.lp-grid-safe{grid-template-columns:1fr}
.lp-grid-how,.lp-grid-safe{gap:36px}
.lp-frame-cols{flex-direction:column}
.lp-frame-cols>div{flex:none!important;border-right:0!important;border-bottom:1px solid #1F1F22}
.lp-frame-cols>div:last-child{border-bottom:0}
.lp-end{flex-direction:column;align-items:flex-start!important}
}
`;

const solidBtn: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  background: "#EDEDED",
  color: "#0B0B0C",
  fontWeight: 600,
  textDecoration: "none",
};

const lineBtn: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 48,
  padding: "0 22px",
  borderRadius: 10,
  border: "1px solid #2A2A2E",
  color: "#EDEDED",
  fontSize: 15,
  fontWeight: 500,
  textDecoration: "none",
};

const dim = (color: string): CSSProperties => ({ color });

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="#EDEDED" />
      <circle cx="9" cy="9" r="2.6" fill="#0B0B0C" />
      <circle cx="19" cy="14" r="2.6" fill="#0B0B0C" />
      <circle cx="9" cy="19" r="2.6" fill="#0B0B0C" />
      <path d="M9 9L19 14L9 19" stroke="#0B0B0C" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
    </svg>
  );
}

function CtaSolid({ children, header, lang }: { children: ReactNode; header?: boolean; lang: LpLang }) {
  return (
    <Link
      to={demoUrl(lang)}
      className="lp-btn lp-solid"
      style={{
        ...solidBtn,
        minHeight: header ? 36 : 48,
        padding: header ? "0 14px" : "0 22px",
        borderRadius: header ? 8 : 10,
        fontSize: header ? 14 : 15,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </Link>
  );
}

function Header({ lang, onLang }: { lang: LpLang; onLang: (lang: LpLang) => void }) {
  const t = getLpDict(lang);
  const langButton = (value: LpLang, label: string, divider: boolean) => (
    <button
      type="button"
      onClick={() => onLang(value)}
      aria-pressed={lang === value}
      className="lp-mono"
      style={{
        borderLeft: divider ? "1px solid #2A2A2E" : undefined,
        background: lang === value ? "#EDEDED" : "transparent",
        color: lang === value ? "#0B0B0C" : "#8F8F94",
      }}
    >
      {label}
    </button>
  );
  return (
    <header style={{ position: "sticky", top: 0, zIndex: 10, background: "#0B0B0C", borderBottom: "1px solid #1F1F22" }}>
      <div className="lp-wrap lp-head">
        <a href="#top" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          <Logo />
          <span style={{ fontWeight: 600, fontSize: 16, letterSpacing: "-0.01em", color: "#EDEDED" }}>GbrainX</span>
        </a>
        <nav className="lp-nav" aria-label={t.navLabel}>
          <a href="#how">{t.navHow}</a>
          <a href="#safety">{t.navSafety}</a>
        </nav>
        <div style={{ flex: "1 1 auto" }} />
        <div
          className="lp-lang"
          role="group"
          aria-label={t.langLabel}
          style={{ display: "flex", border: "1px solid #2A2A2E", borderRadius: 8, overflow: "hidden" }}
        >
          {langButton("ja", "JA", false)}
          {langButton("en", "EN", true)}
        </div>
        <CtaSolid header lang={lang}>{t.ctaDemo}</CtaSolid>
      </div>
    </header>
  );
}

function Hero({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  return (
    <section
      id="top"
      className="lp-wrap"
      style={{ paddingTop: 112, paddingBottom: 72, display: "flex", flexDirection: "column", gap: 28 }}
    >
      <span className="lp-mono" style={{ fontSize: 13, color: "#8F8F94" }}>{t.eyebrow}</span>
      <h1
        style={{
          margin: 0,
          maxWidth: 900,
          fontSize: "clamp(40px, 6.4vw, 76px)",
          lineHeight: 1.08,
          fontWeight: 700,
          letterSpacing: "-0.035em",
        }}
      >
        <span style={{ display: "block" }}>{t.h1a}</span>
        <span style={{ display: "block", color: "#8F8F94" }}>{t.h1b}</span>
      </h1>
      <p style={{ margin: 0, maxWidth: 620, fontSize: 19, color: "#A9A9AE" }}>{t.sub}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <CtaSolid lang={lang}>{t.ctaDemo}</CtaSolid>
        <Link to={demoUrl(lang)} className="lp-btn lp-line" style={lineBtn}>{t.ctaSell}</Link>
        <span className="lp-mono" style={{ marginLeft: 8, fontSize: 13, color: "#8F8F94" }}>
          <span style={dim("#7B7B80")}>$ </span>claude mcp add gbrainx -- npx -y gbrainx-mcp
        </span>
      </div>
    </section>
  );
}

const attemptRow: CSSProperties = {
  display: "flex",
  gap: 10,
  fontSize: 12.5,
  padding: "10px 12px",
  borderRadius: 8,
  background: "#161618",
  color: "#A9A9AE",
};

const frameCol: CSSProperties = {
  minWidth: 0,
  padding: 22,
  display: "flex",
  flexDirection: "column",
};

// Static still of the live agent screen; deliberately not the demo component.
function Product({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  return (
    <section className="lp-wrap" style={{ paddingBottom: 112 }} aria-label={t.fMounted}>
      <div style={{ border: "1px solid #1F1F22", borderRadius: 14, background: "#111113", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderBottom: "1px solid #1F1F22" }}>
          <span className="lp-mono" style={{ fontSize: 12, color: "#8F8F94" }}>gbrainx / live-agent</span>
          <div style={{ flex: "1 1 auto" }} />
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#3DDC97" }}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: "#3DDC97" }} />
            {t.fSolved}
          </span>
        </div>
        <div className="lp-frame-cols">
          <div style={{ ...frameCol, flex: "36 1 320px", gap: 10, borderRight: "1px solid #1F1F22" }}>
            <span style={{ fontSize: 12, color: "#8F8F94" }}>Claude Code</span>
            <div className="lp-mono" style={attemptRow}>
              <span style={dim("#FF6B6B")}>✗</span>{t.fA1}
            </div>
            <div className="lp-mono" style={attemptRow}>
              <span style={dim("#FF6B6B")}>✗</span>{t.fA2}
              <span style={{ marginLeft: "auto", color: "#E5B85C" }}>{t.fLoop}</span>
            </div>
            <div className="lp-mono" style={{ ...attemptRow, background: "#12241B", color: "#CFEFDF" }}>
              <span style={dim("#3DDC97")}>✓</span>{t.fA3}
              <span style={{ marginLeft: "auto", color: "#3DDC97" }}>1.2s</span>
            </div>
          </div>
          <div style={{ ...frameCol, flex: "28 1 240px", gap: 14, borderRight: "1px solid #1F1F22" }}>
            <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.fMatched}</span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>NixOS Native C-Lib Linking Fix</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span className="lp-mono" style={{ fontSize: 32, fontWeight: 500, letterSpacing: "-0.02em" }}>98%</span>
              <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.fPredicted}</span>
            </div>
            <div style={{ height: 4, borderRadius: 4, background: "#232326" }}>
              <div style={{ width: "98%", height: "100%", borderRadius: 4, background: "#EDEDED" }} />
            </div>
            <span className="lp-mono" style={{ fontSize: 12.5, color: "#A9A9AE" }}>$0.50 · {t.fPaid}</span>
          </div>
          <div style={{ ...frameCol, flex: "36 1 280px", gap: 12 }}>
            <span style={{ fontSize: 12, color: "#8F8F94" }}>{t.fMounted}</span>
            <div className="lp-mono" style={{ fontSize: 12.5, lineHeight: 2, color: "#A9A9AE" }}>
              <div><span style={dim("#EDEDED")}>[[nixos-stdenv]]</span></div>
              <div style={{ paddingLeft: 16 }}>└ <span style={dim("#EDEDED")}>[[pkg-config]]</span></div>
              <div style={{ paddingLeft: 32 }}>└ <span style={dim("#EDEDED")}>[[openssl-dev-output]]</span></div>
              <div style={{ marginTop: 6 }}><span style={dim("#3DDC97")}>+</span> nativeBuildInputs = [ pkg-config ];</div>
              <div><span style={dim("#3DDC97")}>+</span> buildInputs = [ openssl ];</div>
            </div>
          </div>
        </div>
      </div>
      <p style={{ margin: "14px 0 0", fontSize: 13, color: "#7B7B80" }}>{t.frameCaption}</p>
    </section>
  );
}

function Problem({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  const items = [t.p1, t.p2, t.p3];
  return (
    <section style={{ borderTop: "1px solid #1F1F22", borderBottom: "1px solid #1F1F22" }} aria-label={t.pLabel}>
      <div className="lp-wrap lp-grid3">
        {items.map((text, index) => (
          <div key={index} style={{ padding: "36px 0", display: "flex", flexDirection: "column", gap: 6 }}>
            <h2 className="lp-mono" style={{ margin: 0, fontSize: 12, fontWeight: 400, color: "#7B7B80" }}>
              {t.pLabel} {index + 1}
            </h2>
            <span style={{ fontSize: 17, fontWeight: 500 }}>{text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const stepBox: CSSProperties = { display: "flex", flexDirection: "column", gap: 14, paddingTop: 20 };
const stepCode: CSSProperties = { marginTop: 8, fontSize: 12.5, lineHeight: 2, color: "#A9A9AE" };

function How({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  return (
    <section
      id="how"
      className="lp-wrap"
      style={{ paddingTop: 120, paddingBottom: 120, display: "flex", flexDirection: "column", gap: 56 }}
    >
      <h2
        style={{
          margin: 0,
          maxWidth: 760,
          fontSize: "clamp(30px, 4vw, 46px)",
          lineHeight: 1.15,
          fontWeight: 700,
          letterSpacing: "-0.03em",
        }}
      >
        {t.howTitle}
      </h2>
      <div className="lp-grid-how">
        <div style={{ ...stepBox, borderTop: "1px solid #2A2A2E" }}>
          <span className="lp-mono" style={{ fontSize: 13, color: "#8F8F94" }}>01</span>
          <h3 style={stepTitle}>{t.s1t}</h3>
          <span style={dim("#A9A9AE")}>{t.s1d}</span>
          <div className="lp-mono" style={stepCode}>
            <div><span style={dim("#3DDC97")}>{t.keep}</span>{"   "}pkg-config</div>
            <div><span style={dim("#3DDC97")}>{t.keep}</span>{"   "}nixos-stdenv</div>
            <div style={dim("#7B7B80")}>{t.prune}  customer-8812</div>
            <div style={dim("#7B7B80")}>{t.prune}  oncall-rotation</div>
          </div>
        </div>
        <div style={{ ...stepBox, borderTop: "1px solid #2A2A2E" }}>
          <span className="lp-mono" style={{ fontSize: 13, color: "#8F8F94" }}>02</span>
          <h3 style={stepTitle}>{t.s2t}</h3>
          <span style={dim("#A9A9AE")}>{t.s2d}</span>
          <div className="lp-mono" style={stepCode}>
            <div>{t.without}  <span style={dim("#FF6B6B")}>0/3</span></div>
            <div>{t.with}  <span style={dim("#3DDC97")}>3/3</span></div>
            <div style={dim("#7B7B80")}>AKIA4XZ7… → [REDACTED_AWS_KEY]</div>
          </div>
        </div>
        <div style={{ ...stepBox, borderTop: "1px solid #EDEDED" }}>
          <span className="lp-mono" style={{ fontSize: 13, color: "#EDEDED" }}>03</span>
          <h3 style={stepTitle}>{t.s3t}</h3>
          <span style={dim("#A9A9AE")}>{t.s3d}</span>
          <div className="lp-mono" style={stepCode}>
            <div>gbrainx.search()</div>
            <div>gbrainx.buy()  <span style={dim("#EDEDED")}>$0.50</span></div>
            <div>gbrainx.mount()  <span style={dim("#3DDC97")}>ok</span></div>
          </div>
        </div>
      </div>
    </section>
  );
}

const stepTitle: CSSProperties = { margin: 0, fontSize: 21, fontWeight: 600, letterSpacing: "-0.01em" };

function Numbers({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  const items = [
    ["0 → 3/3", t.n1],
    ["1.2s", t.n2],
    ["$0.50", t.n3],
    ["90%", t.n4],
  ];
  return (
    <section className="lp-wrap" style={{ paddingBottom: 120 }} aria-label={t.n1}>
      <div className="lp-grid-nums">
        {items.map(([value, label]) => (
          <div key={value} style={{ padding: "36px 0", display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="lp-mono" style={{ fontSize: 36, fontWeight: 500, letterSpacing: "-0.03em" }}>{value}</span>
            <span style={{ fontSize: 14, color: "#8F8F94" }}>{label}</span>
          </div>
        ))}
      </div>
      <p style={{ margin: "12px 0 0", fontSize: 13, color: "#7B7B80" }}>{t.nNote}</p>
    </section>
  );
}

function Safety({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  const items = [
    [t.safe1t, t.safe1d],
    [t.safe2t, t.safe2d],
  ];
  return (
    <section
      id="safety"
      className="lp-wrap"
      style={{ paddingBottom: 120, display: "flex", flexDirection: "column", gap: 48 }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: "clamp(30px, 4vw, 46px)",
          lineHeight: 1.15,
          fontWeight: 700,
          letterSpacing: "-0.03em",
        }}
      >
        {t.safeTitle}
      </h2>
      <div className="lp-grid-safe">
        {items.map(([title, body]) => (
          <div
            key={title}
            style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 20, borderTop: "1px solid #2A2A2E" }}
          >
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{title}</h3>
            <span style={dim("#A9A9AE")}>{body}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Closing({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  return (
    <section style={{ borderTop: "1px solid #1F1F22" }}>
      <div
        className="lp-wrap lp-end"
        style={{
          paddingTop: 120,
          paddingBottom: 120,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 32,
        }}
      >
        <h2
          style={{
            margin: 0,
            maxWidth: 760,
            fontSize: "clamp(32px, 4.6vw, 56px)",
            lineHeight: 1.12,
            fontWeight: 700,
            letterSpacing: "-0.035em",
          }}
        >
          {t.endTitle}
        </h2>
        <CtaSolid lang={lang}>{t.ctaDemo}</CtaSolid>
      </div>
    </section>
  );
}

function Footer({ lang }: { lang: LpLang }) {
  const t = getLpDict(lang);
  return (
    <footer style={{ borderTop: "1px solid #1F1F22" }}>
      <div
        className="lp-wrap"
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 12,
          paddingTop: 24,
          paddingBottom: 24,
          fontSize: 13,
          color: "#7B7B80",
        }}
      >
        <span>{t.footer}</span>
        <span className="lp-mono">claude mcp add gbrainx -- npx -y gbrainx-mcp</span>
      </div>
    </footer>
  );
}

export function Landing({ lang, onLang }: { lang: LpLang; onLang: (lang: LpLang) => void }) {
  return (
    <div
      lang={lang}
      style={{
        background: "#0B0B0C",
        color: "#EDEDED",
        fontFamily: "Inter, 'Noto Sans JP', system-ui, sans-serif",
        lineHeight: 1.6,
      }}
    >
      <style>{STYLES}</style>
      <Header lang={lang} onLang={onLang} />
      <main>
        <Hero lang={lang} />
        <Product lang={lang} />
        <Problem lang={lang} />
        <How lang={lang} />
        <Numbers lang={lang} />
        <Safety lang={lang} />
        <Closing lang={lang} />
      </main>
      <Footer lang={lang} />
    </div>
  );
}
