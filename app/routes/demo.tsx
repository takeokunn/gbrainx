import { palette } from "../demo/palette";
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { AgentView } from "../demo/agent-view";
import { EarningsView } from "../demo/earnings-view";
import { FactoryView } from "../demo/factory-view";
import { Header } from "../demo/header";
import { useDemo } from "../demo/use-demo";
import { demoTerminalData } from "../demo/terminal-data";
import { demoEarningsData, demoFactoryData } from "../demo/display-data";
import { getLang } from "../root-i18n";

export function parseDemoParams(params: URLSearchParams) {
  const session = params.get("session") ?? "";
  return {
    mode: params.get("mode") === "live" ? "live" as const : "mock" as const,
    session: /^[A-Za-z0-9_-]{1,128}$/.test(session) ? session : "demo",
  };
}

export function demoDataAttributes(mode: "mock" | "live", source: "mock" | "live", fallback: readonly string[]) {
  return { "data-mode": mode, "data-source": source, "data-fallback": fallback.length ? fallback.join(",") : undefined };
}

export function meta({ location }: { location: { search: string } }) {
  return [{ title: getLang(location.search) === "ja" ? "GbrainX デモ" : "GbrainX demo" }];
}

export default function Demo() {
  const [params] = useSearchParams();
  const { mode, session } = parseDemoParams(params);
  const view = useDemo(getLang(params.toString()), mode, session);
  const { lang } = view.state;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = view.t.title;
  }, [lang, view.t.title]);
  return (
    <div lang={lang} {...demoDataAttributes(mode, view.state.source, view.state.fallback)}
      style={{
        minHeight: "100vh",
        background: palette.background,
        color: palette.navy,
        fontFamily: '"Inter", "Noto Sans JP", sans-serif',
      }}
    >
      <Header view={view} />
      <div aria-live="polite" style={{ background: "#EAF1FA", padding: "12px 24px", color: palette.navy }}>
        <strong>{view.state.view === "factory" ? view.t.info.stepF : view.state.view === "agent" ? view.t.info.stepA : view.t.info.stepE}</strong>{" · "}
        {view.state.view === "factory" ? (!view.state.loaded ? view.t.info.f0 : view.state.fPhase === 5 ? view.t.info.fDone : view.state.fPhase > 0 ? view.t.info.fGate[view.state.fPhase - 1] : view.state.review === null ? view.t.info.fReview : view.t.info.fReady) : view.state.view === "agent" ? (view.state.imported ? view.t.info.aImported : view.t.info.a[view.state.tPhase]) : view.state.tPhase >= 3 ? view.t.info.eEarned : view.t.info.e0}
      </div>
      <main style={{ maxWidth: 1320, margin: "0 auto" }}>
        {view.state.view === "factory" ? <FactoryView view={view} data={demoFactoryData(view)} /> : view.state.view === "agent" ? <AgentView view={view} data={demoTerminalData(view.t, view.state.tPhase, view.state.imported)} /> : <EarningsView view={view} data={demoEarningsData(view)} />}
      </main>
    </div>
  );
}
