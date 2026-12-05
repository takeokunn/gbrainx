// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { buy, createInitialStore, recordSearch } from "../../packages/core/src/index";
import { saveStore } from "../../packages/web/src/index";
import { useStore } from "./use-store";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); window.localStorage.clear(); });

it("returns export success and failure with a reason", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:test"), revokeObjectURL: vi.fn() }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const initial = createInitialStore();
  const searched = recordSearch(initial, "session", "retry", "2026-01-01T00:00:00Z");
  const bought = buy(searched, searched.packs[0].id, "session", "web", "2026-01-01T00:00:00Z", "tx", searched.rev, 1);
  if (!bought.ok) throw new Error(bought.code);
  saveStore(window.localStorage, bought.store);
  let current!: ReturnType<typeof useStore>;
  function Harness() { current = useStore(); return null; }
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<Harness />));
  let missing: ReturnType<typeof current.download> | undefined;
  await act(async () => { missing = current.download("missing", "brain"); });
  expect(missing).toEqual({ ok: false, reason: "Buy the pack before exporting it." });
  expect(current.message).toBe("Buy the pack before exporting it.");
  let exported: ReturnType<typeof current.download> | undefined;
  await act(async () => { exported = current.download(bought.tx.packId, "brain"); });
  expect(exported).toEqual({ ok: true });
  expect(click).toHaveBeenCalledOnce();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  vi.mocked(URL.createObjectURL).mockImplementationOnce(() => { throw new Error("ZIP failed"); });
  let failed: ReturnType<typeof current.download> | undefined;
  await act(async () => { failed = current.download(bought.tx.packId, "brain"); });
  expect(failed).toEqual({ ok: false, reason: "ZIP failed" });
  expect(current.message).toBe("ZIP failed");
  await act(async () => root.unmount());
});
