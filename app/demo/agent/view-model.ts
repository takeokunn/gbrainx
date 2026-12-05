import { AGENT, PACK, type AgentPhase } from "../model";
import type { Dict } from "../i18n";

// Pure display calculation for the live agent screen (SPEC A-2). Colors follow
// the demo.dc.html reference: green = success, red = failure, yellow = loop.

const GREEN = "#3DDC97";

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
  seconds: string;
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

const NEUTRAL = { bg: "#161618", fg: "#EDEDED", bd: "#2A2A2E", dot: "#EDEDED", blink: true };

export function statusFor(phase: AgentPhase, t: Dict): StatusVM {
  switch (phase) {
    case "stuck":
      return { text: t.status.stuck, bg: "#2A1414", fg: "#FFB4B4", bd: "#5A2626", dot: "#FF6B6B", blink: true };
    case "mounting":
      return { text: t.status.mounting, ...NEUTRAL };
    case "running":
      return { text: t.status.running, ...NEUTRAL };
    case "solved":
      return { text: t.status.solved, bg: "#12241B", fg: "#CFEFDF", bd: "#2E5A45", dot: GREEN, blink: false };
  }
}

export function attempt3For(phase: AgentPhase, t: Dict): AttemptVM | null {
  if (phase === "running") {
    return { bg: "#161618", msgColor: "#8F8F94", msg: t.a3Run, running: true, done: false, seconds: AGENT.attempt3Seconds };
  }
  if (phase === "solved") {
    return { bg: "#12241B", msgColor: GREEN, msg: t.a3Done, running: false, done: true, seconds: AGENT.attempt3Seconds };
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
    budgetFromColor: paid ? "#7C7C81" : "#EDEDED",
    budgetStrike: paid,
    budgetAfter: AGENT.budgetAfter,
    royalty: paid ? AGENT.royaltyAfter : AGENT.royaltyBefore,
    royaltyColor: paid ? GREEN : "#7C7C81",
    attempt3: attempt3For(phase, t),
    buyLabel,
    buyDisabled: paid,
    buyBg: phase === "stuck" ? "#EDEDED" : phase === "solved" ? "#12241B" : "#232326",
    buyFg: phase === "stuck" ? "#0B0B0C" : phase === "solved" ? GREEN : "#A9A9AE",
    mount: paid
      ? { text: phase === "mounting" ? t.fetching : t.tokens, color: phase === "mounting" ? "#8F8F94" : GREEN }
      : null,
    mounted,
    graphTag: mounted ? t.live : t.notMounted,
    graphTagColor: mounted ? GREEN : "#7C7C81",
    graphColor: mounted ? "#EDEDED" : "#7C7C81",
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
