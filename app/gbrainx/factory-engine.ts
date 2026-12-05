import { parse, StaticEvaluationError, type DistilledField, type Pack, type Page } from "../../packages/core/src/index";
import { createFactoryPack, factoryReducer, initialFactoryState, type FactoryState } from "./factory-state";
import { FACTORY_TIMELINE_MS } from "../demo/model";
import { refreshAfterEdit, stageDecide, stageDistill, stageEvaluate, stageScrub } from "./pipeline";

// The pipeline lives here, in a Web Worker or, where there is none, in the page. The page only gets a view of the
// state that holds what the screens render, never the page text, so a large brain never crosses the thread boundary.

export type SourceFile = { name: string; markdown: string };
export type Gate = 0 | 1 | 2 | 3 | 4 | 5;

export type Command =
  | { type: "load"; id: number; source: SourceFile[] }
  | { type: "choose"; ids: string[]; keep: boolean }
  | { type: "edit-field"; field: DistilledField; text: string; sourceId: string }
  | { type: "edit-signatures"; text: string }
  | { type: "flush" }
  | { type: "confirm"; id: number; existingIds: string[]; now: string };

export type ConfirmOutcome =
  | { ok: true; draft: Pack; pages: Page[] }
  | { ok: false; reason: "scrub" | "failed" }
  | { ok: false; reason: "issues"; issues: StaticEvaluationError["issues"] }
  | { ok: false; reason: "message"; message: string };

export type FactoryEvent =
  | { type: "loaded"; id: number; pages: number; view: FactoryState }
  | { type: "rejected"; id: number }
  | { type: "gate"; gate: Gate }
  | { type: "view"; view: FactoryState }
  | { type: "confirmed"; id: number; outcome: ConfirmOutcome; view: FactoryState };

// A gate lasts as long as the same gate does in /demo; a re-run after the author changes something only has to be visible.
const GATE_MS = FACTORY_TIMELINE_MS.slice(1).map((at, index) => at - FACTORY_TIMELINE_MS[index]);
const RERUN_GATE_MS = 120;
const STAGES = [stageDecide, stageDistill, stageScrub, stageEvaluate] as const;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Long enough for any card excerpt.
const EXCERPT_CHARS = 400;

// Everything the screens read, minus the text that only the pipeline needs.
export function toView(state: FactoryState): FactoryState {
  return {
    ...state,
    draft: null,
    pages: state.pages.map((page) => ({ ...page, markdown: "" })),
    paragraphs: state.paragraphs.map((paragraph) => ({ ...paragraph, markdown: paragraph.markdown.slice(0, EXCERPT_CHARS) })),
    scrub: state.scrub && { ...state.scrub, before: "", result: { ...state.scrub.result, markdown: "", changes: [] } },
  };
}

export function createEngine(post: (event: FactoryEvent) => void) {
  let state = initialFactoryState;
  let runId = 0;

  async function run(base: FactoryState, from: 1 | 2, paced: boolean) {
    const mine = ++runId;
    let current = base;
    for (let n = from; n <= 4; n++) {
      if (mine !== runId) return;
      post({ type: "gate", gate: n as Gate });
      // Let the gate paint before the synchronous stage blocks its thread.
      await pause(16);
      if (mine !== runId) return;
      const started = performance.now();
      current = STAGES[n - 1](current);
      if (mine !== runId) return;
      state = current;
      post({ type: "view", view: toView(current) });
      await pause(Math.max(0, (paced ? GATE_MS[n - 1] : RERUN_GATE_MS) - (performance.now() - started) - 16));
    }
    if (mine === runId) post({ type: "gate", gate: 5 });
  }

  function flush() {
    state = refreshAfterEdit(state);
    post({ type: "view", view: toView(state) });
  }

  function confirm(id: number, existingIds: string[], now: string) {
    let next = factoryReducer(state, { type: "confirm-scrub" });
    let outcome: ConfirmOutcome;
    if (!next.scrub?.confirmed) outcome = { ok: false, reason: "scrub" };
    else {
      try {
        const draft = createFactoryPack(next, now, existingIds);
        next = factoryReducer(next, { type: "draft", draft });
        outcome = next.draft ? { ok: true, draft: next.draft, pages: next.pages } : { ok: false, reason: "failed" };
      } catch (error) {
        outcome = error instanceof StaticEvaluationError ? { ok: false, reason: "issues", issues: error.issues }
          : { ok: false, reason: "message", message: error instanceof Error ? error.message : "" };
      }
    }
    state = next;
    post({ type: "confirmed", id, outcome, view: toView(state) });
  }

  function handle(command: Command) {
    switch (command.type) {
      case "load": {
        const pages = parse(command.source);
        if (!pages.length) { post({ type: "rejected", id: command.id }); return; }
        state = factoryReducer(initialFactoryState, { type: "load", pages });
        post({ type: "loaded", id: command.id, pages: pages.length, view: toView(state) });
        void run(state, 1, true);
        return;
      }
      case "choose":
        state = factoryReducer(state, { type: "choose", ids: command.ids, keep: command.keep });
        post({ type: "view", view: toView(state) });
        void run(state, 2, false);
        return;
      case "edit-field": state = factoryReducer(state, { type: "edit-field", field: command.field, text: command.text, sourceId: command.sourceId }); return;
      case "edit-signatures": state = factoryReducer(state, { type: "edit-signatures", text: command.text }); return;
      case "flush": flush(); return;
      case "confirm": confirm(command.id, command.existingIds, command.now); return;
    }
  }

  // Drops the state and stops a run at its next step; a stage already running finishes first.
  function reset() { runId++; state = initialFactoryState; }

  return { handle, reset };
}
