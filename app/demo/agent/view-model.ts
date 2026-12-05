import { palette } from "../palette";
import { AGENT, PACK, type AgentPhase } from "../model";
import type { Dict } from "../i18n";

// Pure display calculation for the live agent screen (SPEC A-2). Colors follow
// the demo.dc.html reference: green = success, red = failure, yellow = loop.

const GREEN = palette.green;

export interface StatusVM {
  text: string;
  bg: string;
  fg: string;
  bd: string;
  dot: string;
  blink: boolean;
}

export interface AttemptVM {
  bg: string;
  msgColor: string;
  msg: string;
  running: boolean;
  done: boolean;
}

export interface AgentVM {
  status: StatusVM;
  paid: boolean;
  budgetFromColor: string;
  budgetStrike: boolean;
  budgetAfter: string;
  royalty: string;
  royaltyColor: string;
  attempt3: AttemptVM | null;
  buyLabel: string;
  buyDisabled: boolean;
  buyBg: string;
  buyFg: string;
  mount: { text: string; color: string } | null;
  mounted: boolean;
  graphTag: string;
  graphTagColor: string;
  graphColor: string;
}

const NEUTRAL = { bg: palette.white, fg: palette.navy, bd: palette.border, dot: palette.blue, blink: true };

export function statusFor(phase: AgentPhase, t: Dict): StatusVM {
  switch (phase) {
    case "stuck":
      return { text: t.status.stuck, bg: palette.redPale, fg: palette.redText, bd: palette.redBorder, dot: palette.red, blink: true };
    case "mounting":
      return { text: t.status.mounting, ...NEUTRAL };
    case "running":
      return { text: t.status.running, ...NEUTRAL };
    case "solved":
      return { text: t.status.solved, bg: palette.greenPale, fg: palette.greenText, bd: palette.greenBorder, dot: GREEN, blink: false };
  }
}

export function attempt3For(phase: AgentPhase, t: Dict): AttemptVM | null {
  if (phase === "running") {
    return { bg: palette.navyPanel, msgColor: palette.mutedOnNavy, msg: t.a3Run, running: true, done: false };
  }
  if (phase === "solved") {
    return { bg: palette.navySuccess, msgColor: palette.mint, msg: t.a3Done, running: false, done: true };
  }
  return null;
}

export function agentVM(phase: AgentPhase, t: Dict): AgentVM {
  const paid = phase !== "stuck";
  const mounted = phase === "running" || phase === "solved";
  const buyLabel = phase === "stuck" ? t.buy : phase === "mounting" ? t.mounting : t.swapped;
  return {
    status: statusFor(phase, t),
    paid,
    budgetFromColor: paid ? palette.muted : palette.navy,
    budgetStrike: paid,
    budgetAfter: AGENT.budgetAfter,
    royalty: paid ? AGENT.royaltyAfter : AGENT.royaltyBefore,
    royaltyColor: paid ? GREEN : palette.muted,
    attempt3: attempt3For(phase, t),
    buyLabel,
    buyDisabled: paid,
    buyBg: phase === "stuck" ? palette.navy : phase === "solved" ? palette.greenPale : palette.bluePale,
    buyFg: phase === "stuck" ? palette.white : phase === "solved" ? palette.greenText : palette.navy,
    mount: paid
      ? { text: phase === "mounting" ? t.fetching : t.tokens, color: phase === "mounting" ? palette.muted : GREEN }
      : null,
    mounted,
    graphTag: mounted ? t.live : t.notMounted,
    graphTagColor: mounted ? GREEN : palette.muted,
    graphColor: mounted ? palette.blue : palette.muted,
  };
}

export interface TreeNodeVM {
  label: string;
  indent: number;
}

// "[[a]]", then "└ [[b]]" indented 18px, then 36px, as in the reference.
export function treeNodes(): TreeNodeVM[] {
  return PACK.nodes.map((id, i) => ({
    label: `${i === 0 ? "" : "└ "}[[${id}]]`,
    indent: i * 18,
  }));
}

export function diffLines(): { sign: string; text: string }[] {
  return AGENT.diff.map((line) => ({ sign: line.slice(0, 1), text: line.slice(1) }));
}
