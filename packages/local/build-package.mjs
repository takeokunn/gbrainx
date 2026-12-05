import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const outDir = fileURLToPath(new URL('./dist/', import.meta.url));
await rm(outDir, { recursive: true, force: true });
await import('./build-core.mjs');
await build({
  configFile: false,
  logLevel: 'warn',
  ssr: { noExternal: true },
  build: {
    ssr: fileURLToPath(new URL('./pack-entry.mjs', import.meta.url)),
    target: 'node22',
    minify: false,
    emptyOutDir: false,
    outDir,
    rollupOptions: { output: { entryFileNames: 'gbrainx.mjs' } },
  },
});
const web = fileURLToPath(new URL('./dist/web/', import.meta.url));
await mkdir(web, { recursive: true });
const include = (path) => !path.endsWith('.map') && !path.endsWith('/.vite') && !path.endsWith('/.assetsignore');
await cp(fileURLToPath(new URL('../../build/client/', import.meta.url)), `${web}/client`, { recursive: true, filter: include });
await cp(fileURLToPath(new URL('../../build/server/assets/', import.meta.url)), `${web}/server/assets`, { recursive: true, filter: include });
