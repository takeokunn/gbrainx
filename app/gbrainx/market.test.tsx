// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buy, createInitialStore, recordSearch } from "../../packages/core/src/index";
import { getDict } from "../demo/i18n";
import { MarketScreen } from "./market";

afterEach(() => { document.body.innerHTML = ""; });

describe("brain export", () => {
  it("shows the error on failure and marks only a successful export done", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const initial = createInitialStore();
    const searched = recordSearch(initial, "session", "retry", "2026-01-01T00:00:00Z");
    const bought = buy(searched, searched.packs[0].id, "session", "web", "2026-01-01T00:00:00Z", "tx", searched.rev, 1);
    if (!bought.ok) throw new Error(bought.code);
    const pack = bought.store.packs[0];
    const result = { id: pack.id, title: pack.title, description: "Expertise", priceUsd: pack.priceUsd, score: 1, owned: true };
    const download = vi.fn().mockReturnValueOnce({ ok: false, reason: "ZIP failed" }).mockReturnValueOnce({ ok: true });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<MarketScreen query="retry" setQuery={() => {}} searched search={() => {}} results={[result]} store={bought.store} ready sessionId="session" buy={() => {}} download={download} markResult={() => {}} />));
    const button = Array.from(container.querySelectorAll("button")).find((element) => element.textContent === getDict("ja").importBtn)!;
    expect(button.disabled).toBe(false);
    await act(async () => button.click());
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("ZIP failed");
    expect(button.disabled).toBe(false);
    await act(async () => button.click());
    expect(download).toHaveBeenCalledWith(result.id, "brain");
    expect(button.textContent).toBe(getDict("ja").importDone);
    expect(button.disabled).toBe(true);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await act(async () => root.unmount());
  });
});
