import type { Dict } from "./i18n";
import fixtures from "./data/fixtures.json";


export type View = "factory" | "agent" | "earnings";
// 0 = idle, 1 to 4 = gate n running, 5 = verification finished
export type FactoryPhase = 0 | 1 | 2 | 3 | 4 | 5;
export type TerminalPhase = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Lang = "ja" | "en";

export interface DemoState {
  lang: Lang; // initial: ?lang=en, else "ja". The restart button never changes it.
  view: View; // initial "factory"
  loaded: boolean; // initial false
  review: null | "keep" | "drop";
  keep: Record<string, boolean>; // initial: only the expertise pages are true
  fPhase: FactoryPhase; // initial 0
  published: boolean; // initial false
  tPhase: TerminalPhase;
  imported: boolean;
  earnSeen: boolean;
}

// SPEC A-3 timing tables, in ms from the press. Index i is the phase reached.
export const FACTORY_TIMELINE_MS = [0, 1000, 2000, 3100, 4200] as const; // fPhase 1..5
export const AGENT_TIMELINE_MS = [0, 800, 1600, 2400, 3300, 4300] as const;

export const MEMORY_PAGES: readonly { id: string; expertise: boolean }[] = fixtures.memoryPages;
export const PACK = fixtures.pack;
export const SESSION = fixtures.session;
export const EARNINGS = fixtures.earningsSeed;

export function defaultKeep(): Record<string, boolean> {
  return Object.fromEntries(MEMORY_PAGES.map((page) => [page.id, page.expertise]));
}

export function initialState(lang: Lang): DemoState {
  return {
    lang,
    view: "factory",
    loaded: false,
    review: null,
    keep: defaultKeep(),
    fPhase: 0,
    published: false,
    tPhase: 0,
    imported: false,
    earnSeen: false,
  };
}

export interface DemoActions {
  setLang(lang: Lang): void; // keeps every other piece of state and every running timer
  setView(view: View): void;
  restart(): void; // everything except lang back to initial; stops all timers
  upload(): void; // loaded = true
  reviewParagraph(decision: "keep" | "drop"): void;
  toggleKeep(id: string): void; // no-op while fPhase is 1..4
  compile(): void; // uploads first when not loaded; replays from the start when finished
  publish(): void; // published = true and view = "agent"
  play(): void;
  importPack(): void;
  resetAgent(): void; // stops session timers and resets the session
}

// What every view receives. Views derive what they draw from state (SPEC A-1, A-2).
export interface DemoView {
  state: DemoState;
  t: Dict;
  actions: DemoActions;
}
