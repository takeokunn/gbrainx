import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { AgentView } from "../demo/agent-view";
import { FactoryView } from "../demo/factory-view";
import { Header } from "../demo/header";
import { useDemo } from "../demo/use-demo";

export function meta() {
  return [{ title: "GbrainX demo" }];
}

export default function Demo() {
  const [params] = useSearchParams();
  const mode = params.get("mode") === "live" ? "live" : "mock";
  const view = useDemo(params.get("lang") === "en" ? "en" : "ja", mode, params.get("session") || "demo");
  const { lang } = view.state;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <div data-mode={mode}
      style={{
        minHeight: "100vh",
        background: "#0B0B0C",
        color: "#EDEDED",
        fontFamily: '"Inter", "Noto Sans JP", sans-serif',
      }}
    >
      <Header view={view} />
      <main style={{ maxWidth: 1320, margin: "0 auto" }}>
        {view.state.view === "factory" ? <FactoryView view={view} /> : <AgentView view={view} />}
      </main>
    </div>
  );
}
