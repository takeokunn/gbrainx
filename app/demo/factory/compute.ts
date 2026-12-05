import { fmt, type Dict } from "../i18n";
import { MEMORY_PAGES, type DemoState, type FactoryPhase } from "../model";

export type GateStatus = "idle" | "running" | "passed";

export interface GateView {
  index: 1 | 2 | 3 | 4;
  label: string;
  status: GateStatus;
  stat: string;
  statColor: string;
  hasLine: boolean;
  lineColor: string;
  circle: { background: string; color: string; border: string };
}

export interface ChipView {
  id: string;
  keep: boolean;
  ariaLabel: string;
  background: string;
  color: string;
  borderStyle: "solid" | "dashed";
  borderColor: string;
  textDecoration: "none" | "line-through";
  dot: string;
}

export interface CompileButtonView {
  label: string;
  disabled: boolean;
  opacity: number;
}

export interface ResultView {
  distillOpacity: number;
  scrubOpacity: number;
  evalOpacity: number;
  evalWith: string;
  evalBarHeight: number;
}

export const EVAL_BAR_MIN_PX = 2;
export const EVAL_BAR_MAX_PX = 88;

export function isBusy(fPhase: FactoryPhase): boolean {
  return fPhase > 0 && fPhase < 5;
}

export function keptCount(keep: DemoState["keep"]): number {
  return MEMORY_PAGES.filter((page) => keep[page.id]).length;
}

export function gateStatus(fPhase: FactoryPhase, index: number): GateStatus {
  if (fPhase < index) return "idle";
  return fPhase === index ? "running" : "passed";
}

const GATE_CIRCLE: Record<GateStatus, GateView["circle"]> = {
  passed: { background: "#12241B", color: "#3DDC97", border: "#2E5A45" },
  running: { background: "transparent", color: "#EDEDED", border: "#3A3A40" },
  idle: { background: "transparent", color: "#5F5F64", border: "#2A2A2E" },
};

export function gateViews(state: DemoState, t: Dict): GateView[] {
  const kept = keptCount(state.keep);
  return t.gates.map((label, i) => {
    const index = (i + 1) as GateView["index"];
    const status = gateStatus(state.fPhase, index);
    return {
      index,
      label,
      status,
      stat:
        status === "passed"
          ? fmt(t.stats[i], { n: kept })
          : status === "running"
            ? t.running
            : "—",
      statColor: status === "passed" ? "#3DDC97" : "#8F8F94",
      hasLine: index > 1,
      lineColor: state.fPhase >= index ? "#3DDC97" : "#2A2A2E",
      circle: GATE_CIRCLE[status],
    };
  });
}

export function chipViews(state: DemoState, t: Dict): ChipView[] {
  return MEMORY_PAGES.map(({ id }) => {
    const keep = !!state.keep[id];
    return {
      id,
      keep,
      ariaLabel: fmt(keep ? t.prune : t.keepIt, { id }),
      background: keep ? "#12241B" : "transparent",
      color: keep ? "#CFEFDF" : "#5F5F64",
      borderStyle: keep ? "solid" : "dashed",
      borderColor: keep ? "#2E5A45" : "#2A2A2E",
      textDecoration: keep ? "none" : "line-through",
      dot: keep ? "#3DDC97" : "#3A3A40",
    };
  });
}

export function compileButton(fPhase: FactoryPhase, t: Dict): CompileButtonView {
  const busy = isBusy(fPhase);
  return {
    label: busy ? t.verifying : fPhase === 5 ? t.again : t.compile,
    disabled: busy,
    opacity: busy ? 0.6 : 1,
  };
}

export function resultView(fPhase: FactoryPhase, evalWith: string): ResultView {
  const done = fPhase >= 5;
  return {
    distillOpacity: fPhase >= 3 ? 1 : 0.35,
    scrubOpacity: fPhase >= 4 ? 1 : 0.35,
    evalOpacity: fPhase >= 4 ? 1 : 0.35,
    evalWith: done ? evalWith : "…",
    evalBarHeight: done ? EVAL_BAR_MAX_PX : EVAL_BAR_MIN_PX,
  };
}
