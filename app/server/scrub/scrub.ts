import type { ScrubItem, ScrubResult } from "../types";

// Pure string processing: runs unchanged in Workers and in the browser (SPEC B-1 gate 3).

interface Detector {
	kind: string;
	pattern: RegExp;
	// Extra check on a regex hit; a rejected hit is left in the text and not counted.
	accept?: (hit: string) => boolean;
}

const MIN_SECRET_LENGTH = 24;
const MIN_ENTROPY_BITS = 3.5;

function shannonEntropy(s: string): number {
	const counts = new Map<string, number>();
	for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
	let bits = 0;
	for (const n of counts.values()) {
		const p = n / s.length;
		bits -= p * Math.log2(p);
	}
	return bits;
}

// Requiring letters and digits keeps plain words and camelCase identifiers out; the
// lookbehind in the SECRET pattern keeps path segments (nix store hashes, URLs) out.
function looksRandom(hit: string): boolean {
	return (
		hit.length >= MIN_SECRET_LENGTH &&
		!hit.includes("REDACTED") &&
		/[A-Za-z]/.test(hit) &&
		/\d/.test(hit) &&
		shannonEntropy(hit) >= MIN_ENTROPY_BITS
	);
}

// HOST lookbehind: a lone preceding slash means a path segment, but "//" starts a URL authority.
// Order matters: specific shapes run before the generic entropy detector so that a
// recognised token gets its own kind.
const DETECTORS: Detector[] = [
	{
		kind: "PRIVATE_KEY",
		pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
	},
	{ kind: "AWS_KEY", pattern: /\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[A-Z0-9]{16}\b/g },
	{
		kind: "GH_TOKEN",
		pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/g,
	},
	{
		kind: "HOST",
		pattern:
			/(?<![\w.-])(?<!(?<!\/)\/)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.(?:local|corp|internal|intranet|lan)\b/gi,
	},
	{
		kind: "SECRET",
		pattern: /(?<![\w./-])[A-Za-z0-9+_=-]{24,}(?![\w/])/g,
		accept: looksRandom,
	},
];

function replaceHits(text: string, d: Detector, onHit: () => void): string {
	return text.replace(d.pattern, (hit) => {
		if (d.accept && !d.accept(hit)) return hit;
		onHit();
		return `[REDACTED_${d.kind}]`;
	});
}

function countHits(text: string): number {
	let total = 0;
	for (const d of DETECTORS) {
		for (const m of text.matchAll(d.pattern)) {
			if (!d.accept || d.accept(m[0])) total += 1;
		}
	}
	return total;
}

export function scrub(text: string): ScrubResult {
	const report: ScrubItem[] = [];
	let out = text;
	for (const d of DETECTORS) {
		let count = 0;
		out = replaceHits(out, d, () => {
			count += 1;
		});
		if (count > 0) report.push({ kind: d.kind, count });
	}
	return { text: out, report, rescan: countHits(out) };
}
