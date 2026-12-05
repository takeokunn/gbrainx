#!/usr/bin/env node
import { createInterface } from "node:readline";
import { createServer } from "./server.js";

const server = createServer();
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
let pending = Promise.resolve();
for await (const line of lines) {
  pending = pending.then(async () => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`);
      return;
    }
    try {
      const response = await server.handle(message);
      if (response !== undefined) process.stdout.write(`${JSON.stringify(response)}\n`);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32603, message: "Internal error" } })}\n`);
    }
  });
}
await pending;
