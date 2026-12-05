import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoMemoryPages } from "../demo-data";
import type { LlmClient, MemoryPage } from "../types";

vi.mock("../distill/distill", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../distill/distill")>()),
  distill: vi.fn(),
}));

import { distill } from "../distill/distill";
import { createGates } from "./gates";

// distill() cannot return a result that fails these checks (its own parseResponse enforces them, and its
// mock output satisfies them), so the gate's re-checks are reachable only by replacing distill().
const awsKey = "AKIA" + "6QZ8P3XY" + "7MNJKL4R";
const pem = "-----BEGIN " + "PRIVATE KEY-----" + "-----END " + "PRIVATE KEY-----";
const envPem = "TOKEN=" + pem + "I";
const pages = () => demoMemoryPages.map((page) => ({ ...page }));
const classifier: LlmClient = { complete: async ({ user }) => JSON.stringify((JSON.parse(user) as Pick<MemoryPage, "id">[]).map(({ id }) => ({ id, class: demoMemoryPages.find((page) => page.id === id)!.class }))) };
const body = [
  "## 症状\n[[stripe-idempotency]] a [c1]", "## 原因\n[[payment-retries]] b [c1]", "## 修正\n[[webhook-dedupe]] c [c1]", "## アンチパターン\nd [c1]",
].join("\n\n");
const good = { markdown: body, nodes: ["stripe-idempotency", "payment-retries", "webhook-dedupe"], citations: [{ id: "c1", source: "stripe-idempotency" }], source: "live" as const };
const given = (result: Partial<typeof good>) => vi.mocked(distill).mockResolvedValue({ ...good, ...result });

beforeEach(() => vi.mocked(distill).mockReset());

describe("compile gate 2 and 3 re-checks on the distill() result", () => {
  it("control: a well-formed distillation passes", async () => {
    given({});
    await expect(createGates({ llm: classifier }).run(pages(), {})).resolves.toMatchObject({ nodes: good.nodes });
  });

  it.each([
    ["a claim without a citation", body.replace("a [c1]", "a")],
    ["a citation id that is not declared", body.replace("a [c1]", "a [zz]")],
    ["a missing heading", body.replace("## 原因\n[[payment-retries]] b [c1]\n\n", "")],
  ])("rejects %s before reporting gate 2", async (_name, markdown) => {
    given({ markdown });
    const gates: number[] = [];
    await expect(createGates({ llm: classifier }).run(pages(), {}, (gate) => gates.push(gate))).rejects.toMatchObject({ message: "gate_failed", gate: "distill" });
    expect(gates).toEqual([1]);
  });

  it("scrubs secrets from nodes and citation sources", async () => {
    given({ nodes: [awsKey, "payment-retries", "webhook-dedupe"], citations: [{ id: "c1", source: awsKey }] });
    const pack = await createGates({ llm: classifier }).run(pages(), {});
    expect(pack.nodes[0]).toBe("[REDACTED_AWS_KEY]");
    expect(pack.citations).toEqual([{ id: "c1", source: "[REDACTED_AWS_KEY]" }]);
    expect(JSON.stringify(pack)).not.toContain(awsKey);
  });

  it.each([
    ["node", { nodes: [envPem, "payment-retries", "webhook-dedupe"] }],
    ["citation source", { citations: [{ id: "c1", source: envPem }] }],
  ])("fails closed when a %s still has a secret after scrubbing", async (_name, override) => {
    given(override);
    await expect(createGates({ llm: classifier }).run(pages(), {})).rejects.toThrow("gate_failed");
  });
});
