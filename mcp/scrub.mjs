

// Pure string processing: runs unchanged in Workers and in the browser (SPEC B-1 gate 3).








const MIN_SECRET_LENGTH = 24;
const MIN_ENTROPY_BITS = 3.5;

function shannonEntropy(s){
	const counts = new Map();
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
function looksRandom(hit){
	return (
		hit.length >= MIN_SECRET_LENGTH &&
		!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(hit) &&
		/[A-Za-z]/.test(hit) &&
		/\d/.test(hit) &&
		shannonEntropy(hit) >= MIN_ENTROPY_BITS
	);
}

function hasJwtHeader(hit){
	try {
		const header = hit.slice(0, hit.indexOf(".")).replace(/-/g, "+").replace(/_/g, "/");
		const parsed= JSON.parse(atob(header));
		return typeof parsed === "object" && parsed !== null && "alg" in parsed && typeof parsed.alg === "string";
	} catch {
		return false;
	}
}

// HOST lookbehind: a lone preceding slash means a path segment, but "//" starts a URL authority.
// Order matters: specific shapes run before the generic entropy detector so that a
// recognised token gets its own kind.
const DETECTORS= [
	{
		kind: "PRIVATE_KEY",
		pattern: /-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g,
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
		kind: "URL_USERINFO",
		pattern: /(?<![a-z0-9+.-])[a-z][a-z0-9+.-]{0,31}:\/\/[^\s/:@]*:[^\s/@]+@/gi,
	},
	{
		kind: "EMAIL",
		pattern: /(?<![\w.+-])[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?![\w-])/gi,
	},
	{
		kind: "AUTHORIZATION",
		pattern: /\bauthorization[ \t]*:[ \t]*[^\s,;]+(?:[ \t]+[^\s,;]+)?/gi,
	},
	{
		kind: "JWT",
		pattern: /(?<![\w.-])[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*(?![\w-]|\.[A-Za-z0-9])/g,
		accept: hasJwtHeader,
	},
	{
		kind: "ENV",
		pattern: /\b(?:[A-Z][A-Z0-9]*_)*(?:KEY|PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|ACCESS_TOKEN)=(?:"[^"]+"|'[^']+'|[^\s"'`;]+)/gi,
	},
	{
		kind: "SECRET",
		pattern: /(?<![\w./-])[A-Za-z0-9+_=-]{24,}(?![\w/])/g,
		accept: looksRandom,
	},
];



function findHits(text){
	const placeholders = Array.from(text.matchAll(/\[REDACTED_[A-Z_]+\]/g), (m) => ({
		start: m.index,
		end: m.index + m[0].length,
	}));
	const hits= [];
	for (const [detector, d] of DETECTORS.entries()) {
		for (const m of text.matchAll(d.pattern)) {
			if (d.accept && !d.accept(m[0])) continue;
			if (d.kind === "EMAIL" && /:\/\/[^\s/]*:$/.test(text.slice(Math.max(0, m.index - 2048), m.index))) continue;
			if (d.kind === "SECRET" && /^[A-Za-z_][A-Za-z0-9_]*=(?:AKIA|ASIA|AGPA|AIDA|AROA)[A-Z0-9]{16}$/.test(m[0])) continue;
			let start = m.index;
			let end = start + m[0].length;
			if (d.kind === "ENV") start += m[0].indexOf("=") + 1;
			if (d.kind === "URL_USERINFO") {
				start += m[0].indexOf(":", m[0].indexOf("://") + 3) + 1;
				end -= 1;
			}
			const value = text.slice(start, end);
			if (d.kind === "ENV" && /^(?:\[REDACTED_(?!SECRET\])[A-Z_]+\]|["']\[REDACTED_[A-Z_]+\]["'])$/.test(value)) continue;
			let low = 0;
			let high = placeholders.length;
			while (low < high) {
				const mid = (low + high) >>> 1;
				if (placeholders[mid].start <= start) low = mid + 1;
				else high = mid;
			}
			const placeholder = placeholders[low - 1];
			if (d.kind !== "ENV" && placeholder && end <= placeholder.end) continue;
			hits.push({ start, end, detector, length: end - start });
		}
	}
	return hits;
}

export function scrub(text){
	const hits = findHits(text).sort((a, b) => a.start - b.start || b.end - a.end || a.detector - b.detector);
	const merged= [];
	for (const hit of hits) {
		const previous = merged[merged.length - 1];
		if (!previous || hit.start >= previous.end) {
			merged.push({ ...hit });
			continue;
		}
		// Merge overlapping ranges; the longest original hit chooses the kind, with detector order breaking ties.
		if (hit.length > previous.length || (hit.length === previous.length && hit.detector < previous.detector)) {
			previous.detector = hit.detector;
			previous.length = hit.length;
		}
		previous.end = Math.max(previous.end, hit.end);
	}
	const counts = new Map();
	let out = "";
	let cursor = 0;
	for (const hit of merged) {
		out += text.slice(cursor, hit.start) + `[REDACTED_${DETECTORS[hit.detector].kind}]`;
		counts.set(hit.detector, (counts.get(hit.detector) ?? 0) + 1);
		cursor = hit.end;
	}
	out += text.slice(cursor);
	const report= DETECTORS.flatMap((d, i) => counts.has(i) ? [{ kind: d.kind, count: counts.get(i)}] : []);
	return { text: out, report, rescan: findHits(out).length };
}


