import { defineConfig } from "@playwright/test";

// Default target is the dev deployment; set E2E_BASE_URL (e.g. http://localhost:5173) to test another origin.
const DEFAULT_BASE_URL = "https://c0mpiled15-dev.bararararatty.workers.dev";

export default defineConfig({
	testDir: "./e2e",
	// `.e2e.ts` keeps vitest (which globs *.test.ts and *.spec.ts) from collecting these files.
	testMatch: "**/*.e2e.ts",
	outputDir: "./test-results",
	reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
	// Timeline assertions read wall-clock timers in the page, so tests run one at a time.
	workers: 1,
	fullyParallel: false,
	retries: 0,
	timeout: 30_000,
	expect: { timeout: 8_000 },
	use: {
		baseURL: process.env.E2E_BASE_URL ?? DEFAULT_BASE_URL,
		screenshot: "only-on-failure",
		trace: "retain-on-failure",
		viewport: { width: 1440, height: 900 },
	},
});
