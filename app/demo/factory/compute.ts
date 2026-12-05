import { palette } from "../palette";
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

export const EVAL_BAR_MIN_PX = 3;
export const EVAL_BAR_MAX_PX = 88;

export function isBusy(fPhase: FactoryPhase): boolean {
  return fPhase > 0 && fPhase < 5;
}

export function keptCount(keep: DemoState["keep"], pages = MEMORY_PAGES): number {
  return pages.filter((page) => keep[page.id]).length;
}

export function gateStatus(fPhase: FactoryPhase, index: number): GateStatus {
  if (fPhase < index) return "idle";
  return fPhase === index ? "running" : "passed";
}

const GATE_CIRCLE: Record<GateStatus, GateView["circle"]> = {
  passed: { background: palette.green, color: palette.white, border: palette.green },
  running: { background: palette.bluePale, color: palette.blue, border: palette.blue },
  idle: { background: palette.white, color: palette.mutedLight, border: palette.border },
};

export function gateViews(state: DemoState, t: Dict, pages = MEMORY_PAGES): GateView[] {
  const kept = keptCount(state.keep, pages);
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
      statColor: status === "passed" ? palette.green : palette.muted,
      hasLine: index > 1,
      lineColor: state.fPhase >= index ? palette.green : palette.border,
      circle: GATE_CIRCLE[status],
    };
  });
}

export function chipViews(state: DemoState, pages = MEMORY_PAGES): ChipView[] {
  return pages.map(({ id }) => {
    const keep = !!state.keep[id];
    return {
      id,
      keep,
      background: keep ? palette.greenPale : "transparent",
      color: keep ? palette.greenText : palette.muted,
      borderStyle: keep ? "solid" : "dashed",
      borderColor: keep ? palette.greenBorder : palette.border,
      textDecoration: keep ? "none" : "line-through",
      dot: keep ? palette.green : palette.borderStrong,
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
