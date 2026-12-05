import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Separate from vite.config.ts: the Cloudflare plugin cannot run inside vitest.
export default defineConfig({ plugins: [tsconfigPaths()], test: { environment: "node" } });
