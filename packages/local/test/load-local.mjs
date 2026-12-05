import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { build } from 'vite';

const local = fileURLToPath(new URL('../', import.meta.url));
const core = fileURLToPath(new URL('../../core/src/index.ts', import.meta.url));
const require = createRequire(import.meta.url);

export async function loadLocal(name) {
  const dir = await mkdtemp(join(tmpdir(), 'gbrainx-local-test-'));
  try {
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [{ name: 'test-core-source', enforce: 'pre', resolveId(source) {
        if (source === './dist/core.mjs') return core;
        if (source === 'react-router') return { id: require.resolve('react-router'), external: true };
      } }],
      build: { ssr: resolve(local, name), target: 'node22', write: false, minify: false },
    });
    const file = join(dir, 'entry.mjs');
    await writeFile(file, output.output.find((item) => item.type === 'chunk').code);
    return { module: await import(pathToFileURL(file).href), close: () => rm(dir, { recursive: true, force: true }) };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
