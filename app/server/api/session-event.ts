import type { SessionEvent } from "../types";

export const MAX_EVENT_BYTES = 64 * 1024;
export const MAX_SESSION_EVENTS = 1000;

export function validSessionId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

function event(value: unknown): value is SessionEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const string = (key: string) => typeof item[key] === "string";
  const number = (key: string) => typeof item[key] === "number" && Number.isFinite(item[key]);
  const keys = (...allowed: string[]) => Object.keys(item).every((key) => allowed.includes(key));
  if (!string("at")) return false;
  switch (item.type) {
    case "attempt": return keys("type", "n", "ok", "message", "seconds", "at") && number("n") && typeof item.ok === "boolean" && string("message") && (item.seconds === undefined || number("seconds"));
    case "loop": case "solved": return keys("type", "at");
    case "search": return keys("type", "errorSignature", "candidates", "at") && string("errorSignature") && Array.isArray(item.candidates) && item.candidates.every((candidate: unknown) => typeof candidate === "string");
    case "simulate": return keys("type", "packId", "prediction", "reason", "at") && string("packId") && number("prediction") && string("reason");
    case "buy": return keys("type", "packId", "transactionId", "balanceUsd", "at") && string("packId") && string("transactionId") && number("balanceUsd");
    case "mount": return keys("type", "packId", "tokens", "at") && string("packId") && number("tokens");
    default: return false;
  }
}

export async function readSessionEvent(request: Request): Promise<SessionEvent | null> {
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > MAX_EVENT_BYTES)) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > MAX_EVENT_BYTES) { await reader.cancel(); return null; }
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return event(value) ? value : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}
