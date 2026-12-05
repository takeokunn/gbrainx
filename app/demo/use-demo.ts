import { getDict } from "./i18n";
import { initialState, type DemoActions, type DemoView, type Lang } from "./model";

// T1 replaces this stub with the real state machine and timers. The signature stays.
const noop = () => {};
const actions: DemoActions = {
  setLang: noop,
  setView: noop,
  restart: noop,
  upload: noop,
  toggleKeep: noop,
  compile: noop,
  publish: noop,
  buy: noop,
  resetAgent: noop,
};

export function useDemo(initialLang: Lang): DemoView {
  const state = initialState(initialLang);
  return { state, t: getDict(state.lang), actions };
}
