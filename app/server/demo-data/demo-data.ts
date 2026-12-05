import type { MemoryPage } from "../types";

// Fake secrets are assembled at runtime so the source holds no literal that a secret
// scanner would flag. None of them is a real credential or host.
export const DEMO_AWS_KEY = "AKIA" + "4XZ7Q2EX" + "5NMPLR3T";
export const DEMO_GH_TOKEN = "ghp" + "_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
export const DEMO_HOST = "internal" + ".corp" + ".local";

// Matches the three scrubbed entries in the SPEC A-3 fixed data.
export const DEMO_SECRET_COUNT = 3;

const page = (
	id: string,
	title: string,
	cls: MemoryPage["class"],
	markdown: string,
): MemoryPage => ({ id, title, markdown, class: cls, keep: cls === "expertise" });

// Same ids and order as app/demo/data/fixtures.json; keep is true only for expertise.
export const demoMemoryPages: MemoryPage[] = [
	page(
		"stripe-idempotency",
		"Stripe idempotency",
		"expertise",
		"# Stripe idempotency\n\nUse an order-specific idempotency key to prevent duplicate charges on retries.",
	),
	page(
		"webhook-dedupe",
		"Webhook deduplication",
		"expertise",
		"# Webhook deduplication\n\nTrack event IDs and skip events that were already processed.",
	),
	page(
		"payment-retries",
		"Payment retries",
		"expertise",
		"# Payment retries\n\nRetry failed payment requests with the same idempotency key.",
	),
	page(
		"acme-checkout",
		"Checkout project",
		"project",
		"# Checkout project\n\nRollout plan and module layout of the checkout project. Specific to one product.",
	),
	page(
		"standup-notes",
		"Standup notes",
		"personal",
		"# Standup notes\n\nWho blocked whom this week, lunch plans, and a note to call the dentist.",
	),
	page(
		"oncall-rotation",
		"On-call rotation",
		"project",
		"# On-call rotation\n\nTeam schedule for the next quarter and the escalation order. Useful only inside the team.",
	),
	page(
		"customer-8812",
		"Customer 8812",
		"pii",
		"# Customer 8812\n\nContact name, phone number and postal address of a customer, copied from a support ticket.",
	),
	page(
		"aws-prod-account",
		"AWS production account",
		"secret",
		"# AWS production account\n\nAccount layout and where the deploy credentials are kept. The credential values themselves were pasted here once and must never be listed.",
	),
];

// Session log for the demo run: two failed attempts, then the fix (SPEC A-2).
// Holds exactly DEMO_SECRET_COUNT secrets: one AWS key, one internal host, one GitHub token.
export function buildDemoSessionLog(): string {
	return [
		"$ nix build . --system aarch64-linux",
		`env: AWS_ACCESS_KEY_ID=${DEMO_AWS_KEY}`,
		"attempt 1: FAIL (exit 1)",
		"ld: cannot find -lssl",
		"",
		"$ nix build . --system aarch64-linux --impure",
		`fetching vendored sources from https://${DEMO_HOST}/vendor.tar.gz`,
		"attempt 2: FAIL (exit 1)",
		"ld: cannot find -lssl",
		"",
		`git remote set-url origin https://x-access-token:${DEMO_GH_TOKEN}@github.com/example/edge.git`,
		"attempt 3: OK (exit 0, 1.2s)",
		"",
		"--- a/flake.nix",
		"+++ b/flake.nix",
		"@@ -12,3 +12,4 @@",
		"+ nativeBuildInputs = [ pkg-config ];",
		"+ buildInputs = [ openssl ];",
		"",
	].join("\n");
}
