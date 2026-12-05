import { describe, expect, it, vi } from "vitest";
import type { SessionEvent } from "../types";
import { createApi, MemoryStore } from "./handler";
import * as scrubModule from "../scrub";

const at = "2026-01-01T00:00:00.000Z";
const attempt: SessionEvent = { type: "attempt", n: 1, ok: false, message: "ld: cannot find -lssl", at };

function client() {
  const store = new MemoryStore();
  const api = createApi({ store });
  const request = (path: string, method = "GET", body?: string) => api(new Request(`https://example.test/api${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body }),
  }), {});
  const post = (event: unknown, session = "one") => request(`/sessions/${session}/events`, "POST", JSON.stringify(event));
  return { store, request, post };
}

async function readEvent(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<SessionEvent> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("SSE event did not arrive within one second")), 1000); }),
    ]);
    expect(result.done).toBe(false);
    return JSON.parse(new TextDecoder().decode(result.value).trim().slice(5)) as SessionEvent;
  } finally {
    clearTimeout(timer);
  }
}

describe("session event ingestion", () => {
  it("bounds search signatures before recording them", async () => {
    const { request, store } = client();
    const scrubSpy = vi.spyOn(scrubModule, "scrub");
    const boundary = "a".repeat(8192);
    const oversized = "あ".repeat(2731);
    try {
      for (const signature of [boundary, oversized]) {
        const query = new URLSearchParams({ sessionId: "one", errorSignature: signature });
        expect((await request(`/packs/search?${query}`)).status).toBe(200);
      }
      expect(store.sessions.get("one")).toMatchObject([
        { type: "search", errorSignature: boundary },
        { type: "search", errorSignature: "[REDACTED]" },
      ]);
      expect(scrubSpy).toHaveBeenCalledWith(boundary);
      expect(scrubSpy).not.toHaveBeenCalledWith(oversized);
    } finally { scrubSpy.mockRestore(); }
  });

  it("scrubs secrets before storage and live SSE delivery", async () => {
    const { request, post, store } = client();
    const values = ["AKIA" + "IOSFODNN7EXAMPLE", "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8", "build-01" + ".corp"];
    const reader = (await request("/sessions/one/events")).body!.getReader();
    try {
      const pending = readEvent(reader);
      expect((await post({ ...attempt, message: values.join(" ") })).status).toBe(200);
      const delivered = await pending;
      for (const value of values) {
        expect(JSON.stringify(delivered)).not.toContain(value);
        expect(JSON.stringify(store.sessions.get("one"))).not.toContain(value);
      }
      expect(delivered).toMatchObject({ message: "[REDACTED_AWS_KEY] [REDACTED_GH_TOKEN] [REDACTED_HOST]" });
    } finally { await reader.cancel(); }
  });
  it("accepts every SessionEvent variant and returns its sequence", async () => {
    const { post } = client();
    const events: SessionEvent[] = [
      attempt,
      { type: "loop", at },
      { type: "search", errorSignature: "error", candidates: ["pack"], at },
      { type: "simulate", packId: "pack", prediction: 0.9, reason: "match", at },
      { type: "buy", packId: "pack", transactionId: "tx", balanceUsd: 9.5, at },
      { type: "mount", packId: "pack", tokens: 10, at },
      { type: "solved", at },
    ];
    for (const [index, event] of events.entries()) {
      const response = await post(event);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, seq: index + 1 });
    }
  });

  it.each([
    ["unknown type", { type: "unknown", at }],
    ["missing field", { type: "attempt", n: 1, ok: false, at }],
    ["wrong boolean", { ...attempt, ok: "false" }],
    ["wrong optional field", { ...attempt, seconds: "1" }],
    ["wrong array member", { type: "search", errorSignature: "error", candidates: [1], at }],
    ["wrong number", { type: "mount", packId: "pack", tokens: "10", at }],
    ["non-object", []],
  ])("rejects %s", async (_label, event) => {
    const { post, store } = client();
    expect((await post(event)).status).toBe(400);
    expect(store.sessions.size).toBe(0);
  });

  it("rejects malformed JSON, oversized bodies, and invalid session IDs", async () => {
    const { request, post, store } = client();
    expect((await request("/sessions/one/events", "POST", "{" )).status).toBe(400);
    expect((await post({ ...attempt, message: "x".repeat(1024 * 1024) })).status).toBe(413);
    expect((await post(attempt, "%20")).status).toBe(400);
    expect((await post(attempt, "x".repeat(1024))).status).toBe(400);
    expect(store.sessions.size).toBe(0);
  });

  it("enforces the event byte limit before storing or delivering", async () => {
    const { request, store } = client();
    const reader = (await request("/sessions/one/events")).body!.getReader();
    const enqueue = vi.spyOn(ReadableStreamDefaultController.prototype, "enqueue");
    const empty = JSON.stringify({ ...attempt, message: "" });
    const padding = 8192 - new TextEncoder().encode(empty).length;
    const message = "é" + "x".repeat(padding - 2);
    const within = JSON.stringify({ ...attempt, message });
    try {
      expect(new TextEncoder().encode(within).length).toBe(8192);
      const pending = readEvent(reader);
      expect((await request("/sessions/one/events", "POST", within)).status).toBe(200);
      expect(await pending).toEqual({ ...attempt, message });
      enqueue.mockClear();
      expect((await request("/sessions/one/events", "POST", JSON.stringify({ ...attempt, message: message + "x" }))).status).toBe(413);
      expect(store.sessions.get("one")).toHaveLength(1);
      expect(enqueue).not.toHaveBeenCalled();
    } finally { enqueue.mockRestore(); await reader.cancel(); }
  });

  it("removes the listener after cancellation", async () => {
    const { request, post } = client();
    const enqueue = vi.spyOn(ReadableStreamDefaultController.prototype, "enqueue");
    try {
      const reader = (await request("/sessions/one/events")).body!.getReader();
      await reader.cancel();
      enqueue.mockClear();
      expect((await post(attempt)).status).toBe(200);
      expect(enqueue).not.toHaveBeenCalled();
    } finally { enqueue.mockRestore(); }
  });

  it("removes a failing listener without failing the recorded purchase", async () => {
    const { request, store } = client();
    const reader = (await request("/sessions/one/events")).body!.getReader();
    const enqueue = vi.spyOn(ReadableStreamDefaultController.prototype, "enqueue").mockImplementation(() => { throw new Error("closed"); });
    try {
      const purchase = await request("/packs/nixos-native-clib-linking/buy", "POST", JSON.stringify({ sessionId: "one" }));
      expect(purchase.status).toBe(200);
      expect(store.sessions.get("one")).toHaveLength(1);
      expect(enqueue).toHaveBeenCalledTimes(1);
      expect((await request("/packs/nixos-native-clib-linking/mount?sessionId=one")).status).toBe(200);
      expect(enqueue).toHaveBeenCalledTimes(1);
    } finally { enqueue.mockRestore(); await reader.cancel(); }
  });

  it("replays existing events before immediately delivering a new event", async () => {
    const { request, post } = client();
    const loop: SessionEvent = { type: "loop", at };
    const solved: SessionEvent = { type: "solved", at };
    expect((await post(attempt)).status).toBe(200);
    expect((await post(loop)).status).toBe(200);
    const response = await request("/sessions/one/events");
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.getReader();
    try {
      expect(await readEvent(reader)).toEqual(attempt);
      expect(await readEvent(reader)).toEqual(loop);
      const pending = readEvent(reader);
      expect((await post(solved)).status).toBe(200);
      expect(await pending).toEqual(solved);
    } finally { await reader.cancel(); }
  });

  it("retains only the latest 1000 events without resetting the sequence", async () => {
    const { post, store, request } = client();
    for (let n = 1; n <= 1001; n++) {
      const response = await post({ ...attempt, n });
      expect(response.status).toBe(200);
      if (n === 1001) expect(await response.json()).toEqual({ ok: true, seq: 1001 });
    }
    expect(store.sessions.get("one")).toHaveLength(1000);
    const reader = (await request("/sessions/one/events")).body!.getReader();
    try { expect(await readEvent(reader)).toEqual({ ...attempt, n: 2 }); } finally { await reader.cancel(); }
  });

  it("clears previously posted events on reset", async () => {
    const { request, post } = client();
    expect((await post(attempt)).status).toBe(200);
    expect((await request("/demo/reset", "POST", "{}")).status).toBe(200);
    const solved: SessionEvent = { type: "solved", at };
    expect((await post(solved)).status).toBe(200);
    const reader = (await request("/sessions/one/events")).body!.getReader();
    try { expect(await readEvent(reader)).toEqual(solved); } finally { await reader.cancel(); }
  });
});
