import {
  AGENT_TIMELINE_MS,
  FACTORY_TIMELINE_MS,
  initialState,
  type AgentPhase,
  type DemoActions,
  type DemoState,
  type FactoryPhase,
  type Lang,
} from "./model";

export function createDemoController(initialLang: Lang) {
  let state: DemoState = initialState(initialLang);
  const listeners = new Set<() => void>();
  const factoryTimers: ReturnType<typeof setTimeout>[] = [];
  const agentTimers: ReturnType<typeof setTimeout>[] = [];

  function update(patch: Partial<DemoState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  function clear(timers: ReturnType<typeof setTimeout>[]) {
    timers.forEach(clearTimeout);
    timers.length = 0;
  }

  function dispose() {
    clear(factoryTimers);
    clear(agentTimers);
  }

  const actions: DemoActions = {
    setLang: (lang) => update({ lang }),
    setView: (view) => update({ view }),
    restart: () => {
      dispose();
      state = initialState(state.lang);
      listeners.forEach((listener) => listener());
    },
    upload: () => update({ loaded: true }),
    toggleKeep: (id) => {
      if (state.fPhase > 0 && state.fPhase < 5) return;
      update({ keep: { ...state.keep, [id]: !state.keep[id] } });
    },
    compile: () => {
      if (state.fPhase > 0 && state.fPhase < 5) return;
      clear(factoryTimers);
      update({ loaded: true, fPhase: 1 });
      FACTORY_TIMELINE_MS.slice(1).forEach((delay, index) => {
        factoryTimers.push(setTimeout(() => update({ fPhase: (index + 2) as FactoryPhase }), delay));
      });
    },
    publish: () => update({ published: true, view: "agent" }),
    buy: () => {
      if (state.aPhase !== "stuck") return;
      update({ aPhase: "mounting" });
      const phases: AgentPhase[] = ["running", "solved"];
      AGENT_TIMELINE_MS.slice(1).forEach((delay, index) => {
        agentTimers.push(setTimeout(() => update({ aPhase: phases[index] }), delay));
      });
    },
    resetAgent: () => {
      clear(agentTimers);
      update({ aPhase: "stuck" });
    },
  };

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    actions,
    dispose,
  };
}
