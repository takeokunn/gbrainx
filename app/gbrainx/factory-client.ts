import { createEngine, type Command, type FactoryEvent } from "./factory-engine";

export type FactoryClient = {
  send: (command: Command) => void;
  // Stops whatever is running and forgets the state.
  cancel: () => void;
  dispose: () => void;
};

// The pipeline in the page itself: the fallback where there is no Worker (tests) or one cannot be made.
function directClient(onEvent: (event: FactoryEvent) => void): FactoryClient {
  const engine = createEngine(onEvent);
  return { send: engine.handle, cancel: engine.reset, dispose: engine.reset };
}

function workerClient(onEvent: (event: FactoryEvent) => void): FactoryClient {
  const spawn = () => {
    const worker = new Worker(new URL("./factory.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (message: MessageEvent<FactoryEvent>) => onEvent(message.data);
    return worker;
  };
  let worker = spawn();
  return {
    send: (command) => worker.postMessage(command),
    // A synchronous stage cannot be interrupted, so a stale run is stopped by replacing its thread.
    cancel: () => { worker.terminate(); worker = spawn(); },
    dispose: () => worker.terminate(),
  };
}

export function createFactoryClient(onEvent: (event: FactoryEvent) => void): FactoryClient {
  if (typeof Worker === "undefined") return directClient(onEvent);
  try { return workerClient(onEvent); } catch { return directClient(onEvent); }
}
