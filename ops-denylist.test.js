import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("denylist gate", () => {
  it("exempts only reserved-domain email matches and retains all other rules", async () => {
    const dir = await mkdtemp(join(tmpdir(), "denylist-test-"));
    try {
      const patterns = join(dir, "patterns");
      const input = join(dir, "input");
      const rules = (await readFile("publish/denylist.example", "utf8")).split("\n").filter((line) => line && !line.startsWith("#"));
      await writeFile(patterns, [...rules, "blocked-marker"].join("\n") + "\n");
      const address = (domain) => "person" + "@" + domain;
      const reserved = ["example.com", "EXAMPLE.ORG", "example.net", "demo.example", "demo.test", "demo.invalid"];
      const ordinary = address("outside.testdomain");
      await writeFile(input, [
        ...reserved.map(address),
        ordinary,
        address("example.com.outside"),
        address("demo.test123"),
        address("demo.invalid-extra"),
        address("demo.testé"),
        `${address("example.com")} ${ordinary}`,
        `${address("example.com")} blocked-marker`,
        "ordinary text",
      ].join("\n") + "\n");
      const script = "source <(awk '/^denylist_hits\\(\\) \\(/ {copy=1} /^tree_hash\\(\\)/ {copy=0} copy {print}' ops); denylist_hits \"$1\" \"$2\"";
      const result = spawnSync("bash", ["-c", script, "test", patterns, input], { encoding: "utf8" });
      expect(result.status).toBe(0);
      expect(result.stdout.trim().split("\n")).toEqual(["7", "8", "9", "10", "11", "12", "13"]);
      await writeFile(patterns, [...rules, rules.at(-1)].join("\n") + "\n");
      const duplicate = spawnSync("bash", ["-c", script, "test", patterns, input], { encoding: "utf8" });
      expect(duplicate.status).toBe(0);
      expect(duplicate.stdout.trim().split("\n").slice(0, 6)).toEqual(["1", "2", "3", "4", "5", "6"]);
      await writeFile(patterns, "[\n");
      const invalid = spawnSync("bash", ["-c", script, "test", patterns, input], { encoding: "utf8" });
      expect(invalid.status).not.toBe(0);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
