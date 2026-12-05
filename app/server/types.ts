// Contract shared by every live-mode task (T7 to T14, SPEC B-0 to B-4). Frozen: if a
// shape has to change, report it to the orchestrator instead of editing it in a lane.

export type PageClass = "expertise" | "project" | "personal" | "pii" | "secret";

export interface MemoryPage {
  id: string; // e.g. "pkg-config"
  title: string;
  markdown: string;
  class: PageClass; // result of the prune gate
  keep: boolean; // final decision after the user toggles
}

export interface ScrubItem {
  kind: string; // e.g. "AWS_KEY", "HOST", "GH_TOKEN"
  count: number;
}

export interface ScrubResult {
  text: string; // secrets replaced by [REDACTED_<KIND>]
  report: ScrubItem[];
  rescan: number; // detections left after the replacement; must be 0 to pass the gate
}

export interface EvalReport {
  tasks: { name: string; without: boolean; with: boolean; seconds: number }[];
  passedWithout: number;
  passedWith: number;
  lift: number; // (passedWith - passedWithout) / tasks.length
}

export interface GBrainPack {
  id: string; // e.g. "nixos-native-clib-linking"
  version: string; // e.g. "1.0"
  title: string;
  errorSignatures: string[]; // e.g. ["ld: cannot find -lssl"]
  markdown: string; // body after the scrub, with [[wiki-link]] and citations
  nodes: string[]; // e.g. ["nixos-stdenv", "pkg-config", "openssl-dev-output"]
  citations: { id: string; source: string }[];
  scrub: ScrubItem[];
  eval: EvalReport;
  priceUsd: number; // 0.5
  creatorShare: number; // 0.9
  status: "draft" | "verified" | "listed" | "rejected";
  createdAt: string; // ISO 8601
}

export interface Wallet {
  id: "agent-demo" | "creator-demo" | "platform" | (string & {});
  balanceUsd: number; // agent-demo starts at 10.00
  budget?: { perPurchaseUsd: number; perSessionUsd: number };
}

export interface Transaction {
  id: string;
  packId: string;
  buyer: string;
  creator: string;
  amountUsd: number; // 0.50
  creatorUsd: number; // 0.45
  platformUsd: number; // 0.05
  sessionId: string;
  at: string; // ISO 8601
}

// SPEC B-4 numbers.
export const PRICE_USD = 0.5;
export const CREATOR_SHARE = 0.9;
export const AGENT_START_BALANCE_USD = 10;
export const PER_PURCHASE_LIMIT_USD = 1;
export const PER_SESSION_LIMIT_USD = 3;
export const AUTO_BUY_MIN_PREDICTION = 0.8; // SPEC D

// One attempt, purchase or result reported by a Claude Code session (SPEC B-3, T13).
export type SessionEvent =
  | { type: "attempt"; n: number; ok: boolean; message: string; seconds?: number; at: string }
  | { type: "loop"; at: string }
  | { type: "search"; errorSignature: string; candidates: string[]; at: string }
  | { type: "simulate"; packId: string; prediction: number; reason: string; at: string }
  | { type: "buy"; packId: string; transactionId: string; balanceUsd: number; at: string }
  | { type: "mount"; packId: string; tokens: number; at: string }
  | { type: "solved"; at: string };

// Port to the Claude API. Real implementation reads ANTHROPIC_API_KEY (a Worker secret
// or .dev.vars on the presenter laptop); tests use a fake. complete() rejects when the
// key is missing or the call fails: callers fall back to the mock value (SPEC C).
export interface LlmClient {
  complete(input: { system: string; user: string; maxTokens?: number }): Promise<string>;
}

export interface LiveEnv {
  ANTHROPIC_API_KEY?: string;
}
