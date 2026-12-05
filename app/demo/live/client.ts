import { MEMORY_PAGES } from "../model";
import type { SessionEvent } from "../../server/types";

export type Source = Pick<EventSource, "onopen" | "onmessage" | "onerror" | "close">;
export interface LiveDependencies {
  fetch: typeof fetch;
  eventSource: (url: string) => Source;
}

export function createLiveClient(deps: LiveDependencies) {
  const requests = new Set<AbortController>();
  const streams = new Set<Source>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;

  async function request(path: string, method: string, body?: unknown): Promise<unknown> {
    const controller = new AbortController();
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(), 10000);
    timers.add(timeout);
    try {
      const response = await deps.fetch(`/api${path}`, {
        method, signal: controller.signal,
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (!response.ok) throw new Error("request failed");
      return await response.json();
    } finally {
      clearTimeout(timeout); timers.delete(timeout); requests.delete(controller);
    }
  }

  function stream(path: string, onEvent: (value: unknown) => boolean, onFailure: () => void, timeoutMs: number, idleTimeout: boolean) {
    let source: Source;
    let timeout: ReturnType<typeof setTimeout>;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true; clearTimeout(timeout); timers.delete(timeout);
      source.close(); streams.delete(source);
    };
    const fail = () => { if (closed || disposed) return; close(); onFailure(); };
    const clear = () => { clearTimeout(timeout); timers.delete(timeout); };
    const arm = () => { clear(); timeout = setTimeout(fail, timeoutMs); timers.add(timeout); };
    try {
      source = deps.eventSource(`/api${path}`);
      streams.add(source);
      timeout = setTimeout(fail, timeoutMs); timers.add(timeout);
      source.onopen = () => { if (!idleTimeout) clear(); };
      source.onmessage = (event) => {
        if (closed || disposed) return;
        if (idleTimeout) arm(); else clear();
        try { if (onEvent(JSON.parse(event.data))) close(); } catch { fail(); }
      };
      source.onerror = fail;
    } catch { if (!disposed) onFailure(); return () => {}; }
    return close;
  }

  return {
    upload: () => request("/memory", "POST", { pages: MEMORY_PAGES.map(({ id, expertise }) => ({ id, title: id, markdown: `# ${id}`, class: expertise ? "expertise" : "project", keep: expertise })) }),
    toggle: (id: string, keep: boolean) => request(`/memory/${encodeURIComponent(id)}`, "PATCH", { keep }),
    compile: () => request("/packs/compile", "POST"),
    publish: (id: string) => request(`/packs/${encodeURIComponent(id)}/publish`, "POST"),
    reset: () => request("/demo/reset", "POST"),
    job: (id: string, onEvent: (value: unknown) => boolean, onFailure: () => void) => stream(`/jobs/${encodeURIComponent(id)}/events`, onEvent, onFailure, 60000, true),
    session: (id: string, onEvent: (event: SessionEvent) => void, onFailure: () => void) => stream(`/sessions/${encodeURIComponent(id)}/events`, (value) => { onEvent(value as SessionEvent); return false; }, onFailure, 30000, false),
    dispose: () => { disposed = true; requests.forEach((request) => request.abort()); streams.forEach((source) => source.close()); streams.clear(); timers.forEach(clearTimeout); timers.clear(); },
  };
}
export type LiveClient = ReturnType<typeof createLiveClient>;
