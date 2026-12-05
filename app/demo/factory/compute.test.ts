import { describe, expect, it } from "vitest";
import { getDict } from "../i18n";
import { initialState, type DemoState, type FactoryPhase } from "../model";
import {
  chipViews,
  compileButton,
  gateStatus,
  gateViews,
  isBusy,
  keptCount,
  resultView,
} from "./compute";

const t = getDict("ja");
const at = (fPhase: FactoryPhase, patch: Partial<DemoState> = {}): DemoState => ({
  ...initialState("ja"),
  loaded: true,
  fPhase,
  ...patch,
});

describe("gates", () => {
  it("derives each gate status from fPhase", () => {
    const table: Record<number, string[]> = {
      0: ["idle", "idle", "idle", "idle"],
      1: ["running", "idle", "idle", "idle"],
      2: ["passed", "running", "idle", "idle"],
      3: ["passed", "passed", "running", "idle"],
      4: ["passed", "passed", "passed", "running"],
      5: ["passed", "passed", "passed", "passed"],
    };
    for (const [phase, expected] of Object.entries(table)) {
      const got = [1, 2, 3, 4].map((i) => gateStatus(Number(phase) as FactoryPhase, i));
      expect(got).toEqual(expected);
    }
  });

  it("shows dash, running label, or the stat value", () => {
    expect(gateViews(at(0), t).map((g) => g.stat)).toEqual(["—", "—", "—", "—"]);
    expect(gateViews(at(2), t).map((g) => g.stat)).toEqual(["3件保持", t.running, "—", "—"]);
    expect(gateViews(at(5), t).map((g) => g.stat)).toEqual(["3件保持", "3ノード", "3件除去", "+100%"]);
  });

  it("fills {n} with the kept count", () => {
    const state = at(5, { keep: { ...initialState("ja").keep, "standup-notes": true } });
    expect(keptCount(state.keep)).toBe(4);
    expect(gateViews(state, t)[0].stat).toBe("4件保持");
  });

  it("turns a connector green when the gate to its right has started", () => {
    const lines = (state: DemoState) =>
      gateViews(state, t)
        .filter((g) => g.hasLine)
        .map((g) => g.lineColor);
    expect(lines(at(0))).toEqual(Array(3).fill("#2A2A2E"));
    expect(lines(at(2))).toEqual(["#3DDC97", "#2A2A2E", "#2A2A2E"]);
    expect(gateViews(at(1), t).map((g) => g.hasLine)).toEqual([false, true, true, true]);
  });

  it("colors circles by status", () => {
    const [passed, running, idle] = gateViews(at(2), t).map((g) => g.circle.border);
    expect([passed, running, idle]).toEqual(["#2E5A45", "#3A3A40", "#2A2A2E"]);
  });
});

describe("chips", () => {
  it("keeps the expertise pages and prunes the rest", () => {
    const chips = chipViews(at(0), t);
    expect(chips).toHaveLength(8);
    expect(chips.filter((c) => c.keep).map((c) => c.id)).toEqual([
      "nixos-stdenv",
      "pkg-config",
      "openssl-dev-output",
    ]);
    expect(chips[0]).toMatchObject({
      ariaLabel: "nixos-stdenv を枝刈り",
      borderStyle: "solid",
      textDecoration: "none",
    });
    expect(chips[3]).toMatchObject({
      ariaLabel: "acme-edge-server を保持",
      borderStyle: "dashed",
      textDecoration: "line-through",
    });
  });
});

describe("compile button", () => {
  it("is compile, verifying (disabled), then again", () => {
    expect(compileButton(0, t)).toEqual({ label: t.compile, disabled: false, opacity: 1 });
    for (const phase of [1, 2, 3, 4] as const) {
      expect(isBusy(phase)).toBe(true);
      expect(compileButton(phase, t)).toEqual({ label: t.verifying, disabled: true, opacity: 0.6 });
    }
    expect(compileButton(5, t)).toEqual({ label: t.again, disabled: false, opacity: 1 });
  });
});

describe("result cards", () => {
  it("raises opacity as gates pass", () => {
    const ops = ([0, 1, 2, 3, 4, 5] as const).map((p) => {
      const r = resultView(p, "3/3");
      return [r.distillOpacity, r.scrubOpacity, r.evalOpacity];
    });
    expect(ops).toEqual([
      [0.35, 0.35, 0.35],
      [0.35, 0.35, 0.35],
      [0.35, 0.35, 0.35],
      [1, 0.35, 0.35],
      [1, 1, 1],
      [1, 1, 1],
    ]);
  });

  it("grows the bar and fills the score only when finished", () => {
    expect(resultView(4, "3/3")).toMatchObject({ evalWith: "…", evalBarHeight: 2 });
    expect(resultView(5, "3/3")).toMatchObject({ evalWith: "3/3", evalBarHeight: 88 });
  });
});
