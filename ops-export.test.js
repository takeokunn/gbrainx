import { chmod, mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("exports executable bits from the selected revision for included and mapped files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "publish-export-"));
  const run = (command, args, cwd = dir) => {
    const result = spawnSync(command, args, { cwd, encoding: "utf8" });
    expect(result.stderr, `${command} ${args.join(" ")}`).not.toMatch(/Error:/);
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  };
  const jj = (...args) => run("jj", ["--config", 'user.name="Test"', "--config", 'user.email="test@example.invalid"', ...args]);
  try {
    jj("git", "init", "--colocate");
    await mkdir(join(dir, "publish"));
    await mkdir(join(dir, "source"));
    await mkdir(join(dir, ".work", "publish"), { recursive: true });
    await writeFile(join(dir, "publish", "manifest.txt"), "include source/\nmap source/tool mapped/tool\n");
    await writeFile(join(dir, "source", "tool"), "tool\n");
    await writeFile(join(dir, "source", "plain.sh"), "plain\n");
    await chmod(join(dir, "source", "tool"), 0o755);
    await chmod(join(dir, "source", "plain.sh"), 0o644);
    jj("commit", "-m", "first");
    const first = jj("log", "--no-graph", "-r", "@-", "-T", "commit_id");
    await chmod(join(dir, "source", "tool"), 0o644);
    await chmod(join(dir, "source", "plain.sh"), 0o755);
    jj("commit", "-m", "second");
    const second = jj("log", "--no-graph", "-r", "@-", "-T", "commit_id");
    const ops = await readFile(resolve("ops"), "utf8");
    const exportFunction = ops.slice(ops.indexOf("cmd_publish_export() ("), ops.indexOf("\n# Fails closed:", ops.indexOf("cmd_publish_export() (")));
    expect(exportFunction).toContain("cmd_publish_export()");
    const script = `${exportFunction}\nroot=$1; work=$root/.work/publish; tree=$work/tree; cmd_publish_export "$2"`;
    const executable = async (path) => Boolean((await stat(join(dir, ".work", "publish", "tree", path))).mode & 0o111);
    run("bash", ["-c", script, "test", dir, first]);
    expect(await executable("source/tool")).toBe(true);
    expect(await executable("mapped/tool")).toBe(true);
    expect(await executable("source/plain.sh")).toBe(false);
    run("bash", ["-c", script, "test", dir, second]);
    expect(await executable("source/tool")).toBe(false);
    expect(await executable("mapped/tool")).toBe(false);
    expect(await executable("source/plain.sh")).toBe(true);
    const fail = (override) => spawnSync("bash", ["-c", `${exportFunction}\n${override}\nroot=$1; work=$root/.work/publish; tree=$work/tree; cmd_publish_export "$2"`, "test", dir, first], { cwd: dir, encoding: "utf8" });
    expect(fail("grep() { return 2; }").status).not.toBe(0);
    expect(fail('jj() { case " $* " in *" file list "*) return 2 ;; *) command jj "$@" ;; esac; }').status).not.toBe(0);
    expect(fail('jj() { case "$*" in *"if(executable"*) return 2 ;; *) command jj "$@" ;; esac; }').status).not.toBe(0);
    for (const name of ['bad"name', "bad\\name", "bad\nname"]) {
      await writeFile(join(dir, "source", name), "unsafe\n");
      jj("commit", "-m", "unsafe path");
      const unsafe = jj("log", "--no-graph", "-r", "@-", "-T", "commit_id");
      expect(spawnSync("bash", ["-c", script, "test", dir, unsafe], { cwd: dir, encoding: "utf8" }).status).not.toBe(0);
      await rm(join(dir, "source", name));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
