import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { scrub } from "./scrub.mjs";

describe("scrub URL detector", () => {
  it("removes a password when URL userinfo has no username", () => {
    const password = "s" + "hort";
    const input = "https://:" + password + "@example.test/path";
    const result = scrub(input);
    expect(result.text).toBe("https://:[REDACTED_URL_USERINFO]@example.test/path");
    expect(result.rescan).toBe(0);
  });

  it("removes the entire password when it contains a colon", () => {
    const password = "first" + ":" + "second";
    const result = scrub("https://user:" + password + "@example.test/path");
    expect(result.text).toBe("https://user:[REDACTED_URL_USERINFO]@example.test/path");
    expect(result.rescan).toBe(0);
  });
  it("handles long scheme-like input within a bounded time", () => {
    for (const repetitions of [32000, 500000]) {
      const script = `import { scrub } from './mcp/scrub.mjs'; const text = 'a.'.repeat(${repetitions}); const result = scrub(text); if (result.text !== text || result.rescan !== 0) process.exit(1);`;
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { timeout: 5000, encoding: "utf8" });
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
    }
  });
});
