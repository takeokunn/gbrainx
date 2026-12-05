import { SESSION, PACK } from "../../demo/model";
import { buildDemoSessionLog } from "../demo-data";
import { distill, hasCitationsForEveryClaim } from "../distill/distill";
import { createAnthropicClient } from "../llm/anthropic";
import { createOpenAIClient } from "../llm/openai";
import { classifyPages, passesPruneGate } from "../prune/classify";
import { scrub } from "../scrub";
import { CREATOR_SHARE, PRICE_USD, type LiveEnv, type LlmClient } from "../types";
import type { GateRunner } from "./handler";

const mockClient: LlmClient = { async complete() { throw new Error("Mock"); } };

export function selectLlmClient(env: LiveEnv): LlmClient {
  if (env.LLM_PROVIDER !== undefined) {
    if (env.LLM_PROVIDER === "anthropic") return createAnthropicClient(env);
    if (env.LLM_PROVIDER === "openai") return createOpenAIClient(env);
    console.warn("Invalid LLM_PROVIDER; using mock LLM");
    return mockClient;
  }
  if (env.ANTHROPIC_API_KEY) return createAnthropicClient(env);
  if (env.OPENAI_API_KEY) return createOpenAIClient(env);
  return mockClient;
}

export class GateError extends Error {
  constructor(readonly gate: "input" | "prune" | "distill" | "scrub") { super("gate_failed"); }
}

export function createGates(options: { llm?: LlmClient; scrub?: typeof scrub } = {}): GateRunner {
  return {
    async run(pages, env, onGate, sessionDiff) {
      const liveEnv = env && typeof env === "object" ? env as LiveEnv : {};
      const llm = options.llm ?? selectLlmClient(liveEnv);
      const keys = [liveEnv.ANTHROPIC_API_KEY, liveEnv.OPENAI_API_KEY].filter((key): key is string => !!key);
      const removeKey = (text: string) => keys.reduce((value, key) => value.split(key).join("[REDACTED]"), text);
      const counts = new Map<string, number>();
      const cleanInput = (text: string, collect = false) => {
        const result = scrub(removeKey(text));
        if (result.rescan !== 0) throw new GateError(collect ? "input" : "scrub");
        if (collect) for (const item of result.report) counts.set(item.kind, (counts.get(item.kind) ?? 0) + item.count);
        return result.text;
      };
      const safePages = pages.map((page) => {
        const idReport = scrub(removeKey(page.id));
        if (!/^[A-Za-z0-9._-]{1,64}$/.test(page.id) || idReport.report.some(({ kind }) => ["AWS_KEY", "GH_TOKEN", "PRIVATE_KEY", "JWT", "HOST"].includes(kind)) || removeKey(page.id) !== page.id) throw new GateError("input");
        return { ...page, title: cleanInput(page.title, true), markdown: cleanInput(page.markdown, true) };
      });
      const safeDiff = cleanInput(sessionDiff ?? buildDemoSessionLog(), true);
      const classification = await classifyPages(safePages, llm);
      const selected = classification.pages.map((page, index) => ({ ...page, keep: pages[index].keep }));
      if (!passesPruneGate(selected)) throw new GateError("prune");
      onGate?.(1, classification.source);

      const result = await distill(selected.filter((page) => page.keep), safeDiff, llm);
      if (!hasCitationsForEveryClaim(result.markdown, result.citations)) throw new GateError("distill");
      onGate?.(2, result.source);

      const cleaned = (options.scrub ?? scrub)(removeKey(result.markdown));
      if (cleaned.rescan !== 0) throw new GateError("scrub");
      for (const item of cleaned.report) counts.set(item.kind, (counts.get(item.kind) ?? 0) + item.count);
      onGate?.(3, "live");

      const pack = {
        id: "nixos-native-clib-linking", version: "1.0", title: PACK.title,
        errorSignatures: [SESSION.searchQuery], markdown: cleaned.text,
        nodes: result.nodes.map((node) => cleanInput(node)),
        citations: result.citations.map(({ id, source }) => ({ id: cleanInput(id), source: cleanInput(source) })),
        scrub: [...counts].map(([kind, count]) => ({ kind, count })),
        eval: { tasks: PACK.nodes.map((name) => ({ name, without: false, with: true, seconds: 0 })), passedWithout: 0, passedWith: 3, lift: 1 },
        priceUsd: PRICE_USD, creatorShare: CREATOR_SHARE, status: "verified" as const, createdAt: new Date().toISOString(),
      };
      onGate?.(4, "mock");
      return pack;
    },
  };
}
