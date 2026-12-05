import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("denylist gate", () => {
  it("checks added lines while allowing deletion-only diffs", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ship-denylist-"));
    try {
      const ops = await readFile("ops", "utf8");
      const functions = ops.slice(ops.indexOf("denylist_hits() ("), ops.indexOf("tree_hash()"));
      const start = ops.indexOf('  patterns="$(mktemp)"; added="$(mktemp)"', ops.indexOf("cmd_ship()"));
      const end = ops.indexOf('\n  if [ -n "$(jj diff', start);
      expect(start).toBeGreaterThan(0);
      expect(end).toBeGreaterThan(start);
      const check = ops.slice(start, end);
      const script = `set -e\n${functions}\nfail() { exit 1; }\ndenylist() { printf '%s\\n' fixture-blocked-name > "$1"; }\ndiff_file=$1; jj() { cat "$diff_file"; }\n${check}`;
      for (const [diff, expected] of [["-removed\n", 0], ["+ordinary\n", 0], ["+fixture-blocked-name\n", 1]]) {
        const file = join(dir, "diff");
        await writeFile(file, diff);
        const result = spawnSync("bash", ["-c", script, "test", file], { encoding: "utf8" });
        expect(result.status, result.stderr).toBe(expected);
      }
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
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
