import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("guard and ops denylist", () => {
  it("allow only reserved-domain matches while retaining other rules", async () => {
    const dir = await mkdtemp(join(tmpdir(), "guard-test-"));
    try {
      await mkdir(join(dir, "publish"));
      const example = await readFile("publish/denylist.example", "utf8");
      await writeFile(join(dir, "publish/denylist.example"), example);
      await writeFile(join(dir, "publish/denylist.local"), "blocked-marker\n");
      const rules = example.split("\n").filter((line) => line && !line.startsWith("#"));
      const patterns = join(dir, "patterns");
      const file = join(dir, "input");
      await writeFile(patterns, [...rules, "blocked-marker"].join("\n") + "\n");
      const address = (domain) => "person" + "@" + domain;
      const cases = [
        [address("example.com"), false],
        [address("demo.invalid"), false],
        [address("outside.testdomain"), true],
        [`${address("example.com")} ${address("outside.testdomain")}`, true],
        [`${address("example.com")} blocked-marker`, true],
        [address("demo.test123"), true],
      ];
      const script = "source <(awk '/^denylist_hits\\(\\) \\(/ {copy=1} /^tree_hash\\(\\)/ {copy=0} copy {print}' ops); denylist_hits \"$1\" \"$2\"";
      for (const [text, blocked] of cases) {
        const input = JSON.stringify({ tool_name: "Write", tool_input: { file_path: "samples/test.md", content: text } });
        const guard = spawnSync("bash", [".claude/hooks/guard.sh"], { input, env: { ...process.env, CLAUDE_PROJECT_DIR: dir, FACTORY_ROLE: "" }, encoding: "utf8" });
        expect(guard.status).toBe(blocked ? 2 : 0);
        await writeFile(file, text);
        const ops = spawnSync("bash", ["-c", script, "test", patterns, file], { encoding: "utf8" });
        expect(ops.status).toBe(0);
        expect(ops.stdout.trim() !== "").toBe(blocked);
      }
      await writeFile(join(dir, "publish/denylist.local"), rules.at(-1) + "\n");
      const guard = spawnSync("bash", [".claude/hooks/guard.sh"], { input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "samples/test.md", content: address("example.com") } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir, FACTORY_ROLE: "" }, encoding: "utf8" });
      expect(guard.status).toBe(2);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
