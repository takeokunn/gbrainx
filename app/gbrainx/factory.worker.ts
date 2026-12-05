/// <reference lib="webworker" />
import { createEngine, type Command } from "./factory-engine";

const engine = createEngine((event) => self.postMessage(event));
self.onmessage = (message: MessageEvent<Command>) => engine.handle(message.data);
