import { describe, expect, it } from "vitest";
import { getDict } from "../i18n";
import { agentVM, attempt3For, diffLines, treeNodes } from "./view-model";

const ja = getDict("ja");
const en = getDict("en");

describe("agentVM", () => {
  it("stuck: red blinking status, budget intact, no royalty, buy enabled", () => {
    const vm = agentVM("stuck", ja);
    expect(vm.status).toMatchObject({ text: ja.status.stuck, dot: "#D64545", blink: true });
    expect(vm.paid).toBe(false);
    expect(vm.budgetStrike).toBe(false);
    expect(vm.royalty).toBe("+$0.00");
    expect(vm.royaltyColor).toBe("#4A6380");
    expect(vm.attempt3).toBeNull();
    expect(vm.buyLabel).toBe(ja.buy);
    expect(vm.buyDisabled).toBe(false);
    expect(vm.buyBg).toBe("#062544");
    expect(vm.mount).toBeNull();
    expect(vm.mounted).toBe(false);
    expect(vm.graphTag).toBe(ja.notMounted);
    expect(vm.graphColor).toBe("#4A6380");
  });

  it("mounting: neutral blinking status, paid, buy disabled, fetching, tree still gray", () => {
    const vm = agentVM("mounting", en);
    expect(vm.status).toMatchObject({ text: en.status.mounting, dot: "#1E5AA8", blink: true });
    expect(vm.paid).toBe(true);
    expect(vm.budgetStrike).toBe(true);
    expect(vm.budgetAfter).toBe("$9.50");
    expect(vm.royalty).toBe("+$0.45");
    expect(vm.royaltyColor).toBe("#16A36A");
    expect(vm.attempt3).toBeNull();
    expect(vm.buyLabel).toBe(en.mounting);
    expect(vm.buyDisabled).toBe(true);
    expect(vm.mount).toEqual({ text: en.fetching, color: "#4A6380" });
    expect(vm.mounted).toBe(false);
    expect(vm.graphTag).toBe(en.notMounted);
  });

  it("running: same look with running text, attempt 3 spinning, tokens, tree white and live", () => {
    const vm = agentVM("running", ja);
    expect(vm.status).toMatchObject({ text: ja.status.running, blink: true });
    expect(vm.attempt3).toMatchObject({ running: true, done: false, msg: ja.a3Run });
    expect(vm.buyLabel).toBe(ja.swapped);
    expect(vm.buyBg).toBe("#DCE8F7");
    expect(vm.mount).toEqual({ text: ja.tokens, color: "#16A36A" });
    expect(vm.mounted).toBe(true);
    expect(vm.graphTag).toBe(ja.live);
    expect(vm.graphTagColor).toBe("#16A36A");
    expect(vm.graphColor).toBe("#1E5AA8");
  });

  it("solved: green status, attempt 3 done with seconds, green swapped button", () => {
    const vm = agentVM("solved", en);
    expect(vm.status).toMatchObject({ text: en.status.solved, dot: "#16A36A", blink: false });
    expect(vm.attempt3).toMatchObject({ running: false, done: true, msg: en.a3Done });
    expect(vm.buyBg).toBe("#E3F6EC");
    expect(vm.buyFg).toBe("#0E7A4F");
    expect(vm.buyDisabled).toBe(true);
    expect(vm.mounted).toBe(true);
  });
});

describe("fixtures", () => {
  it("attempt 3 is hidden before running", () => {
    expect(attempt3For("stuck", ja)).toBeNull();
    expect(attempt3For("mounting", ja)).toBeNull();
  });

  it("builds the tree with growing indent", () => {
    expect(treeNodes()).toEqual([
      { label: "[[stripe-idempotency]]", indent: 0 },
      { label: "└ [[idempotency-key]]", indent: 18 },
      { label: "└ [[webhook-dedupe]]", indent: 36 },
    ]);
  });

  it("splits the diff into sign and text", () => {
    expect(diffLines()).toEqual([
      { sign: "+", text: " idempotencyKey: order.id" },
      { sign: "+", text: " if (seen(event.id)) return;" },
    ]);
  });
});
