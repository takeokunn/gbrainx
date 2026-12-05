import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("serves initialize and tools/list over process stdio", async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL("./bin.js", import.meta.url))], { stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout });
  const replies = [];
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`child exited ${code}`)));
    lines.on("line", (line) => replies.push(JSON.parse(line)));
  });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } } })}\n`);
  child.stdin.end(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
  await done;
  expect(replies).toHaveLength(2);
  expect(replies.find((reply) => reply.id === 1).result.serverInfo.name).toBe("gbrainx-mcp");
  expect(replies.find((reply) => reply.id === 2).result.tools.map((tool) => tool.name).sort()).toEqual(["buy", "mount", "search", "simulate"]);
});

it("continues after malformed requests and an invalid pack id", async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL("./bin.js", import.meta.url))], { cwd: "/", stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout });
  const replies = [];
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`child exited ${code}`)));
    lines.on("line", (line) => replies.push(JSON.parse(line)));
  });
  child.stdin.write("{invalid\n");
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mount", arguments: { packId: "\ud800" } } })}\n`);
  child.stdin.end(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" })}\n`);
  await done;
  expect(replies[0].error.code).toBe(-32700);
  expect(replies[1].result.isError).toBe(true);
  expect(replies[2]).toMatchObject({ id: 2, result: {} });
});

it("returns an internal error and continues after an unexpected exception", async () => {
  const preload = `data:text/javascript,${encodeURIComponent('globalThis.fetch = async () => { throw { get cause() { throw new Error("unexpected"); } }; };')}`;
  const child = spawn(process.execPath, ["--import", preload, fileURLToPath(new URL("./bin.js", import.meta.url))], { stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout });
  const replies = [];
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`child exited ${code}`)));
    lines.on("line", (line) => replies.push(JSON.parse(line)));
  });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "buy", arguments: { packId: "p" } } })}\n`);
  child.stdin.end(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" })}\n`);
  await done;
  expect(replies[0]).toMatchObject({ id: 1, error: { code: -32603 } });
  expect(replies[1]).toMatchObject({ id: 2, result: {} });
});
