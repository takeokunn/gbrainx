import { createEngine, type Command, type FactoryEvent } from "./factory-engine";

export type FactoryClient = {
  send: (command: Command) => void;
  // Stops whatever is running and forgets the state.
  cancel: () => void;
  dispose: () => void;
};

// A worker that has not answered by now is taken to have failed to start.
const HANDSHAKE_MS = 10_000;

// The pipeline in the page itself: the fallback where there is no Worker (tests) or it cannot run.
function directClient(onEvent: (event: FactoryEvent) => void): FactoryClient {
  const engine = createEngine(onEvent);
  return { send: engine.handle, cancel: engine.reset, dispose: engine.reset };
}

export function createFactoryClient(onEvent: (event: FactoryEvent) => void): FactoryClient {
  if (typeof Worker === "undefined") return directClient(onEvent);
  let worker: Worker | undefined;
  let fallback: FactoryClient | undefined;
  // What was sent since the worker started, until its first event shows it runs; a worker that never starts is replaced
  // by the page itself, which then gets the same commands.
  let unanswered: Command[] = [];
  let proven = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function failOver() {
    if (fallback) return;
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    fallback = directClient(onEvent);
    const replay = unanswered;
    unanswered = [];
    for (const command of replay) fallback.send(command);
  }
  function spawn() {
    const mine = new Worker(new URL("./factory.worker.ts", import.meta.url), { type: "module" });
    worker = mine;
    proven = false;
    unanswered = [];
    mine.onmessage = (message: MessageEvent<FactoryEvent>) => {
      if (mine !== worker) return;
      proven = true;
      unanswered = [];
      clearTimeout(timer);
      onEvent(message.data);
    };
    mine.onerror = mine.onmessageerror = () => { if (mine === worker && !proven) failOver(); };
  }
  try { spawn(); } catch { return directClient(onEvent); }

  return {
    send: (command) => {
      if (fallback) { fallback.send(command); return; }
      if (!proven) {
        unanswered.push(command);
        timer ??= setTimeout(failOver, HANDSHAKE_MS);
      }
      worker!.postMessage(command);
    },
    // A synchronous stage cannot be interrupted, so a stale run is stopped by replacing its thread.
    cancel: () => {
      if (fallback) { fallback.cancel(); return; }
      clearTimeout(timer);
      timer = undefined;
      worker?.terminate();
      spawn();
    },
    dispose: () => { clearTimeout(timer); worker?.terminate(); fallback?.dispose(); },
  };
}
