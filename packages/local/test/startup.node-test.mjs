import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, mkdir, realpath, stat, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('development startup builds missing core once', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gbrainx-startup-'));
  const project = fileURLToPath(new URL('../../../', import.meta.url));
  try {
    await mkdir(join(root, 'packages'));
    const local = join(project, 'packages/local');
    await cp(local, join(root, 'packages/local'), { recursive: true, filter: (path) => !path.startsWith(join(local, 'dist')) });
    await cp(join(project, 'packages/core'), join(root, 'packages/core'), { recursive: true });
    await symlink(await realpath(join(project, 'node_modules')), join(root, 'node_modules'));
    const core = join(root, 'packages/local/dist/core.mjs');
    await assert.rejects(stat(core), { code: 'ENOENT' });
    const run = () => spawnSync(process.execPath, [join(root, 'packages/local/bin/gbrainx.mjs'), 'cache', 'clear'], {
      env: { ...process.env, HOME: root }, encoding: 'utf8',
    });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.stdout.trim(), 'Cache cleared.');
    const built = await stat(core);
    const second = run();
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.stdout.trim(), 'Cache cleared.');
    assert.equal((await stat(core)).mtimeMs, built.mtimeMs);
  } finally { await rm(root, { recursive: true, force: true }); }
});
