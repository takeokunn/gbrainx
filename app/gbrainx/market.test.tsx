// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createInitialStore, parse, type Pack } from "../../packages/core/src/index";
import { saveStore } from "../../packages/web/src/index";
import { createFactoryPack, factoryReducer, initialFactoryState } from "./factory-state";
import { BuyerScreen, EarningsScreen } from "./market";
import { runPipeline } from "./pipeline";
import { useStore } from "./use-store";

let root: Root | undefined;
beforeEach(() => { vi.useFakeTimers(); (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.innerHTML = ""; window.localStorage.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

const sample = parse(Object.entries(import.meta.glob<string>("../../samples/brain/**/*.md", { eager: true, query: "?raw", import: "default" })).map(([path, markdown]) => ({ name: path.replace("../../samples/brain/", ""), markdown })));
function publishedPack(): Pack {
  return createFactoryPack(runPipeline(factoryReducer(initialFactoryState, { type: "load", pages: sample })), "2026-01-01T00:00:00.000Z");
}

async function mount(ui: (app: ReturnType<typeof useStore>) => React.ReactNode, packs: Pack[]) {
  const store = createInitialStore();
  saveStore(window.localStorage, { ...store, rev: 1, packs: [...store.packs, ...packs] });
  let current!: ReturnType<typeof useStore>;
  function Harness() { current = useStore("en"); return <>{ui(current)}</>; }
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<Harness />));
  return { container, app: () => current };
}
const find = (container: HTMLElement, label: string) => Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.includes(label))!;

it("opens with the search already run, buys the published pack by id and records it solved on its own", async () => {
  const pack = publishedPack();
  // An older listing with the same title and a different id must never be the one bought.
  const older: Pack = { ...pack, id: `${pack.id}-old`, author: "seed", errorSignatures: ["unrelated words"], nodes: [] };
  const onEarnings = vi.fn();
  const { container, app } = await mount((state) => <BuyerScreen lang="en" app={state} packId={pack.id} onEarnings={onEarnings} onStartOver={vi.fn()} />, [older, { ...pack, author: "you" }]);
  const text = () => container.textContent ?? "";
  expect(text()).toContain(`gbrainx.search("${pack.errorSignatures[0]}")`);
  expect(text()).toContain(`${pack.title} · $${pack.priceUsd.toFixed(2)} · Match 100% · 0 secrets`);
  expect(text()).not.toContain("gbrainx.buy(");
  const buttons = Array.from(container.querySelectorAll("button")).map((element) => element.textContent);
  expect(buttons.filter((label) => label === "Buy")).toHaveLength(1);
  expect(buttons).not.toContain("Earnings →");

  await act(async () => find(container, "Buy").click());
  expect(app().store.ledger.map((tx) => tx.packId)).toEqual([pack.id]);
  expect(text()).toContain(`gbrainx.buy("${pack.id}")`);
  expect(find(container, "Running…").disabled).toBe(true);
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(text()).toContain("solved · result recorded");
  expect(app().store.ledger[0].result).toBe("solved");
  expect(Array.from(container.querySelectorAll("button")).some((element) => element.textContent === "Buy")).toBe(false);
  await act(async () => find(container, "See earnings").click());
  expect(onEarnings).toHaveBeenCalledOnce();
  expect(find(container, "Export skill")).toBeDefined();
  await act(async () => find(container, "Start over").click());
});

it("shows the author's own pack highlighted with real figures", async () => {
  const pack = { ...publishedPack(), author: "you" as const };
  const { container } = await mount((state) => <EarningsScreen store={state.store} lang="en" onStartOver={vi.fn()} />, [pack]);
  expect(container.querySelector("h1")?.textContent).toBe("Earnings");
  expect(container.querySelector('[data-testid="earn-balance"]')?.textContent).toBe("$13.36");
  expect(container.textContent).toContain(pack.title);
  expect(container.textContent).not.toContain("The demo pack is not listed yet.");
});
