import { chmod, mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it("exports executable bits from the selected revision for included and mapped files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "publish-export-"));
  const env = { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}` };
  const run = (command, args, cwd = dir) => {
    const result = spawnSync(command, args, { cwd, encoding: "utf8", env });
    if (result.error) throw result.error;
    expect(result.stderr, `${command} ${args.join(" ")}`).not.toMatch(/Error:/);
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  };
  const commit = (message) => {
    run("git", ["add", "-A"]);
    run("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", message]);
    return run("git", ["rev-parse", "HEAD"]);
  };
  try {
    run("git", ["init"]);
    await mkdir(join(dir, "bin"));
    await writeFile(join(dir, "bin", "jj"), `#!/bin/bash
set -e
shift
if [ "$1" = log ]; then revision=\${4#exactly(}; revision=\${revision%, 1)}; git rev-parse "$revision"; exit; fi
[ "$1" = file ] || exit 2
action=$2; revision=$4; shift 4
if [ "$action" = show ]; then
  path=\${1#root:}; path=\${path#\\\"}; path=\${path%\\\"}
  git show "$revision:$path"
elif [ "$action" = list ]; then
  template=$2
  while IFS= read -r -d '' entry; do
    mode=\${entry%% *}; path=\${entry#*$'\\t'}
    path=\${path//\\\\/\\\\\\\\}
    case "$template" in
      *'if(executable'*) [ "$mode" != 100755 ] || printf '%s\\n' "$path" ;;
      *) printf '%s\\0' "$path" ;;
    esac
  done < <(git ls-tree -rz "$revision")
else exit 2; fi
`);
    await chmod(join(dir, "bin", "jj"), 0o755);
    await mkdir(join(dir, "publish"));
    await mkdir(join(dir, "source"));
    await mkdir(join(dir, ".work", "publish"), { recursive: true });
    await writeFile(join(dir, "publish", "manifest.txt"), "include source/\nmap source/tool mapped/tool\n");
    await writeFile(join(dir, "source", "tool"), "tool\n");
    await writeFile(join(dir, "source", "plain.sh"), "plain\n");
    await chmod(join(dir, "source", "tool"), 0o755);
    await chmod(join(dir, "source", "plain.sh"), 0o644);
    const first = commit("first");
    await chmod(join(dir, "source", "tool"), 0o644);
    await chmod(join(dir, "source", "plain.sh"), 0o755);
    const second = commit("second");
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
    const fail = (override) => spawnSync("bash", ["-c", `${exportFunction}\n${override}\nroot=$1; work=$root/.work/publish; tree=$work/tree; cmd_publish_export "$2"`, "test", dir, first], { cwd: dir, encoding: "utf8", env });
    expect(fail("grep() { return 2; }").status).not.toBe(0);
    expect(fail('jj() { case " $* " in *" file list "*) return 2 ;; *) command jj "$@" ;; esac; }').status).not.toBe(0);
    expect(fail('jj() { case "$*" in *"if(executable"*) return 2 ;; *) command jj "$@" ;; esac; }').status).not.toBe(0);
    for (const name of ['bad"name', "bad\\name", "bad\nname"]) {
      await writeFile(join(dir, "source", name), "unsafe\n");
      const unsafe = commit("unsafe path");
      expect(spawnSync("bash", ["-c", script, "test", dir, unsafe], { cwd: dir, encoding: "utf8", env }).status, JSON.stringify(name)).not.toBe(0);
      await rm(join(dir, "source", name));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
