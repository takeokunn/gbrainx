import { build } from 'vite';
import { fileURLToPath } from 'node:url';

await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    target: 'node22',
    minify: false,
    outDir: fileURLToPath(new URL('./dist/', import.meta.url)),
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'core.mjs',
    },
  },
});
