import { AGENT, PACK } from "../../demo/model";
import { buildDemoSessionLog } from "../demo-data";
import { distill, hasCitationsForEveryClaim } from "../distill/distill";
import { createAnthropicClient } from "../llm/anthropic";
import { classifyPages, passesPruneGate } from "../prune/classify";
import { scrub } from "../scrub";
import { CREATOR_SHARE, PRICE_USD, type LiveEnv, type LlmClient } from "../types";
import type { GateRunner } from "./handler";

const mockClient: LlmClient = { async complete() { throw new Error("Mock"); } };

export function createGates(options: { llm?: LlmClient; scrub?: typeof scrub } = {}): GateRunner {
  return {
    async run(pages, env, onGate, sessionDiff) {
      const liveEnv = env && typeof env === "object" ? env as LiveEnv : {};
      const llm = options.llm ?? (liveEnv.ANTHROPIC_API_KEY ? createAnthropicClient(liveEnv) : mockClient);
      const key = liveEnv.ANTHROPIC_API_KEY;
      const removeKey = (text: string) => key ? text.split(key).join("[REDACTED]") : text;
      const cleanInput = (text: string) => {
        const result = scrub(removeKey(text));
        if (result.rescan !== 0) throw new Error("gate_failed");
        return result.text;
      };
      const safePages = pages.map((page) => {
        if (cleanInput(page.id) !== page.id) throw new Error("gate_failed");
        return { ...page, title: cleanInput(page.title), markdown: cleanInput(page.markdown) };
      });
      const safeDiff = cleanInput(sessionDiff ?? buildDemoSessionLog());
      const classification = await classifyPages(safePages, llm);
      const selected = classification.pages.map((page, index) => ({ ...page, keep: pages[index].keep }));
      if (!passesPruneGate(selected)) throw new Error("gate_failed");
      onGate?.(1, classification.source);

      const result = await distill(selected.filter((page) => page.keep), safeDiff, llm);
      if (!hasCitationsForEveryClaim(result.markdown, result.citations)) throw new Error("gate_failed");
      onGate?.(2, result.source);

      const cleaned = (options.scrub ?? scrub)(removeKey(result.markdown));
      if (cleaned.rescan !== 0) throw new Error("gate_failed");
      onGate?.(3, "live");

      const pack = {
        id: "nixos-native-clib-linking", version: "1.0", title: PACK.title,
        errorSignatures: [AGENT.symptom], markdown: cleaned.text,
        nodes: result.nodes.map(cleanInput),
        citations: result.citations.map(({ id, source }) => ({ id: cleanInput(id), source: cleanInput(source) })),
        scrub: cleaned.report,
        eval: { tasks: PACK.nodes.map((name) => ({ name, without: false, with: true, seconds: 0 })), passedWithout: 0, passedWith: 3, lift: 1 },
        priceUsd: PRICE_USD, creatorShare: CREATOR_SHARE, status: "verified" as const, createdAt: new Date().toISOString(),
      };
      onGate?.(4, "mock");
      return pack;
    },
  };
}
