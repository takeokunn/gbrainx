import { AGENT_TIMELINE_MS, FACTORY_TIMELINE_MS, initialState, type TerminalPhase, type DemoActions, type DemoState, type FactoryPhase, type Lang } from "./model";
import { createLiveClient, type LiveClient } from "./live/client";

export function createDemoController(initialLang: Lang, options: { mode?: "mock" | "live"; session?: string; createClient?: () => LiveClient } = {}) {
  type Fallback = "job" | "session" | "memory" | "publish" | "reset";
  type Snapshot = DemoState & { source: "mock" | "live"; fallback: Fallback[] };
  const freshState = (lang: Lang): Snapshot => ({ ...initialState(lang), source: options.mode === "live" ? "live" : "mock", fallback: [] });
  let state = freshState(initialLang);
  const listeners = new Set<() => void>();
  const factoryTimers: ReturnType<typeof setTimeout>[] = [];
  const agentTimers: ReturnType<typeof setTimeout>[] = [];
  let client: LiveClient | undefined;
  let generation = 0;
  let sessionFailed = false;
  let packId = "nixos-native-clib-linking";
  let closeJob: (() => void) | undefined;
  let pendingUpload: Promise<void> | undefined;
  let keepVersion = 0;
  function update(patch: Partial<Snapshot>) { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); }
  function fail(part: Fallback, current: number) {
    if (generation !== current || state.fallback.includes(part)) return;
    const fallback = [...state.fallback, part];
    update({ fallback, source: fallback.includes("job") && fallback.includes("session") ? "mock" : "live" });
  }
  function clear(timers: ReturnType<typeof setTimeout>[]) { timers.forEach(clearTimeout); timers.length = 0; }
  function dispose() { generation++; clear(factoryTimers); clear(agentTimers); closeJob?.(); closeJob = undefined; client?.dispose(); client = undefined; }
  function start(reset = false) {
    if (options.mode !== "live" || client) return;
    client = options.createClient?.() ?? createLiveClient({ fetch: (...args) => globalThis.fetch(...args), eventSource: (url) => new EventSource(url) });
    const current = generation;
    sessionFailed = false;
    const active = client;
    const subscribe = () => {
      if (generation !== current) return;
      active.session(options.session || "demo", (event) => {
        if (generation !== current) return;
        if (event.type === "buy") update({ tPhase: 3 });
        else if (event.type === "mount") update({ tPhase: 4 });
        else if (event.type === "attempt" && event.n >= 3) update({ tPhase: event.ok ? 6 : 5 });
        else if (event.type === "solved") update({ tPhase: 6 });
        else if (event.type === "loop") update({ tPhase: 0 });
      }, () => {
        if (generation !== current) return;
        fail("session", current);
        sessionFailed = true;
        if (state.tPhase > 0 && state.tPhase < 6) {
          update({ tPhase: 0 });
          mockBuy();
        }
      });
    };
    if (reset) void active.reset().then(subscribe, () => { fail("reset", current); subscribe(); }); else subscribe();
  }
  function mockCompile() {
    clear(factoryTimers); update({ loaded: true, fPhase: 1 });
    FACTORY_TIMELINE_MS.slice(1).forEach((delay, index) => factoryTimers.push(setTimeout(() => update({ fPhase: (index + 2) as FactoryPhase }), delay)));
  }
  function mockBuy() {
    if (state.tPhase > 0 && state.tPhase < 6) return;
    clear(agentTimers);
    update({ tPhase: 1 });
    AGENT_TIMELINE_MS.slice(1).forEach((delay, index) => agentTimers.push(setTimeout(() => update({ tPhase: (index + 2) as TerminalPhase }), delay)));
  }
  async function upload() {
    update({ loaded: true });
    if (!client || state.fallback.includes("memory")) return;
    const current = generation;
    const version = keepVersion;
    await client.upload().then((result) => {
      if (generation !== current) return;
      const pages = (result as { pages?: unknown }).pages;
      if (!Array.isArray(pages) || !pages.every((page) => page && typeof page.id === "string" && typeof page.keep === "boolean")) throw new Error("invalid pages");
      if (keepVersion === version) update({ keep: Object.fromEntries(pages.map((page) => [page.id, page.keep])) });
    }).catch(() => { fail("memory", current); });
  }
  const actions: DemoActions = {
    setLang: (lang) => update({ lang }), setView: (view) => update({ view, earnSeen: state.earnSeen || (view === "earnings" && state.tPhase >= 3) }),
    restart: () => {
      pendingUpload = undefined; keepVersion++;
      const active = !!client; dispose(); state = freshState(state.lang); listeners.forEach((listener) => listener());
      if (active) start(true);
    },
    upload: () => { pendingUpload = upload(); },
    reviewParagraph: (review) => { if (!(state.fPhase > 0 && state.fPhase < 5)) update({ review }); },
    toggleKeep: (id) => {
      if (state.fPhase > 0 && state.fPhase < 5) return;
      keepVersion++;
      const keep = !state.keep[id]; update({ keep: { ...state.keep, [id]: keep } });
      if (client) {
        const active = client, current = generation;
        pendingUpload = (pendingUpload ?? Promise.resolve()).then(() => generation === current && !state.fallback.includes("memory") ? active.toggle(id, keep) : undefined).then(() => undefined, () => { fail("memory", current); });
      }
    },
    compile: () => {
      if (state.fPhase > 0 && state.fPhase < 5) return;
      if (!state.loaded) { pendingUpload = upload(); return; }
      if (state.review === null) return;
      if (!client || state.fallback.includes("job")) { mockCompile(); return; }
      const uploaded = state.loaded ? (pendingUpload ?? Promise.resolve()) : upload();
      clear(factoryTimers); closeJob?.(); update({ loaded: true, fPhase: 1 });
      const current = generation;
      const fallback = () => { if (generation === current) { fail("job", current); mockCompile(); } };
      const active = client;
      void uploaded.then(() => generation === current ? active.compile() : undefined).then((result) => {
        if (generation !== current || !client) return;
        const jobId = (result as { jobId?: unknown }).jobId;
        if (typeof jobId !== "string" || !jobId) throw new Error("invalid job");
        closeJob = client.job(jobId, (value) => {
          if (generation !== current) return true;
          const event = value as { phase?: unknown; pack?: { id?: unknown }; error?: unknown };
          if (event.error || !Number.isInteger(event.phase) || Number(event.phase) < 1 || Number(event.phase) > 5) throw new Error("invalid job event");
          if (event.phase === 5) { if (typeof event.pack?.id !== "string") throw new Error("missing pack"); packId = event.pack.id; }
          update({ fPhase: event.phase as FactoryPhase }); return event.phase === 5;
        }, fallback);
      }).catch(fallback);
    },
    publish: () => { update({ published: true, view: "agent" }); const current = generation; if (client && !state.fallback.includes("publish")) void client.publish(packId).catch(() => { fail("publish", current); }); },
    play: () => { if (state.tPhase > 0 && state.tPhase < 6) return; update({ imported: false }); if (!client || sessionFailed) mockBuy(); },
    importPack: () => { if (state.tPhase === 6) update({ imported: true }); },
    resetAgent: () => { clear(agentTimers); update({ tPhase: 0, imported: false }); },
  };
  return { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); }, actions, start, dispose };
}
