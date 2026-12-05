import { describe, expect, it } from "vitest";
import { getDict } from "../i18n";
import { agentVM, attempt3For, diffLines, treeNodes } from "./view-model";

const ja = getDict("ja");
const en = getDict("en");

describe("agentVM", () => {
  it("stuck: red blinking status, budget intact, no royalty, buy enabled", () => {
    const vm = agentVM("stuck", ja);
    expect(vm.status).toMatchObject({ text: ja.status.stuck, dot: "#FF6B6B", blink: true });
    expect(vm.paid).toBe(false);
    expect(vm.budgetStrike).toBe(false);
    expect(vm.royalty).toBe("+$0.00");
    expect(vm.royaltyColor).toBe("#5F5F64");
    expect(vm.attempt3).toBeNull();
    expect(vm.buyLabel).toBe(ja.buy);
    expect(vm.buyDisabled).toBe(false);
    expect(vm.buyBg).toBe("#EDEDED");
    expect(vm.mount).toBeNull();
    expect(vm.mounted).toBe(false);
    expect(vm.graphTag).toBe(ja.notMounted);
    expect(vm.graphColor).toBe("#5F5F64");
  });

  it("mounting: neutral blinking status, paid, buy disabled, fetching, tree still gray", () => {
    const vm = agentVM("mounting", en);
    expect(vm.status).toMatchObject({ text: en.status.mounting, dot: "#EDEDED", blink: true });
    expect(vm.paid).toBe(true);
    expect(vm.budgetStrike).toBe(true);
    expect(vm.budgetAfter).toBe("$9.50");
    expect(vm.royalty).toBe("+$0.45");
    expect(vm.royaltyColor).toBe("#3DDC97");
    expect(vm.attempt3).toBeNull();
    expect(vm.buyLabel).toBe(en.mounting);
    expect(vm.buyDisabled).toBe(true);
    expect(vm.mount).toEqual({ text: en.fetching, color: "#8F8F94" });
    expect(vm.mounted).toBe(false);
    expect(vm.graphTag).toBe(en.notMounted);
  });

  it("running: same look with running text, attempt 3 spinning, tokens, tree white and live", () => {
    const vm = agentVM("running", ja);
    expect(vm.status).toMatchObject({ text: ja.status.running, blink: true });
    expect(vm.attempt3).toMatchObject({ running: true, done: false, msg: ja.a3Run });
    expect(vm.buyLabel).toBe(ja.swapped);
    expect(vm.buyBg).toBe("#232326");
    expect(vm.mount).toEqual({ text: ja.tokens, color: "#3DDC97" });
    expect(vm.mounted).toBe(true);
    expect(vm.graphTag).toBe(ja.live);
    expect(vm.graphTagColor).toBe("#3DDC97");
    expect(vm.graphColor).toBe("#EDEDED");
  });

  it("solved: green status, attempt 3 done with seconds, green swapped button", () => {
    const vm = agentVM("solved", en);
    expect(vm.status).toMatchObject({ text: en.status.solved, dot: "#3DDC97", blink: false });
    expect(vm.attempt3).toMatchObject({ running: false, done: true, msg: en.a3Done, seconds: "1.2s" });
    expect(vm.buyBg).toBe("#12241B");
    expect(vm.buyFg).toBe("#3DDC97");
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
      { label: "[[nixos-stdenv]]", indent: 0 },
      { label: "└ [[pkg-config]]", indent: 18 },
      { label: "└ [[openssl-dev-output]]", indent: 36 },
    ]);
  });

  it("splits the diff into sign and text", () => {
    expect(diffLines()).toEqual([
      { sign: "+", text: " nativeBuildInputs = [ pkg-config ];" },
      { sign: "+", text: " buildInputs = [ openssl ];" },
    ]);
  });
});
