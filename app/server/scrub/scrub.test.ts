import { describe, expect, it } from "vitest";
import fixtures from "../../demo/data/fixtures.json";
import { DEMO_SECRET_COUNT, buildDemoSessionLog, demoMemoryPages } from "../demo-data";
import { scrub } from "./scrub";

// Fake secrets are assembled at runtime so no literal reaches a secret scanner.
const AWS = "AKIA" + "IOSFODNN7EXAMPLE";
const GH = "ghp" + "_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
const KEY_BEGIN = "-----BEGIN RSA PRIVATE" + " KEY-----";
const KEY_END = "-----END RSA PRIVATE" + " KEY-----";
const KEY_BODY = ["MIIBVQIBADAN", "BgkqhkiG9w0B", "AQEFAASCAT8w"].join("") + "\n" + "ggE7AgEAAkEAu1SU";
const RANDOM = "x9Kf2Lq8" + "Zr4Tn7Vb" + "3Wc6Yd1H" + "g5Js0Pa";

describe("scrub detectors", () => {
	it("does not exempt random strings containing REDACTED", () => {
		for (const secret of [RANDOM + "REDACTED", "REDACTED" + RANDOM, RANDOM.slice(0, 16) + "REDACTED" + RANDOM.slice(16)]) {
			const r = scrub(secret);
			expect(r.text).toBe("[REDACTED_SECRET]");
			expect(r.report).toEqual([{ kind: "SECRET", count: 1 }]);
			expect(r.rescan).toBe(0);
		}
	});

	it("detects additional credential and identity shapes", () => {
		const cases = [
			{ input: "user" + "@example.com", kind: "EMAIL" },
			{ input: "KEY" + "=value", kind: "ENV" },
			{ input: "PASSWORD" + "=short", kind: "ENV" },
			{ input: "DB_PASSWORD" + "=short", kind: "ENV" },
			{ input: "DB_PASSWORD" + '="short value"', kind: "ENV" },
			{ input: "API_KEY" + "='short value'", kind: "ENV" },
			{ input: "PASSWORD" + "=[REDACTED_SECRET]", kind: "ENV" },
			{ input: "Authorization" + ": Bearer short", kind: "AUTHORIZATION" },
			{ input: ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "c2lnbmF0dXJl"].join("."), kind: "JWT" },
			{ input: [btoa(JSON.stringify({ alg: "HS256" })), "d", "ef"].join("."), kind: "JWT" },
		];
		for (const { input, kind } of cases) {
			const r = scrub(input);
			expect(r.report).toEqual([{ kind, count: 1 }]);
			expect(r.text).not.toContain(input);
			expect(r.rescan).toBe(0);
			expect(scrub(r.text).report).toEqual([]);
		}
	});

	it("merges overlapping matches and assigns the longest match's kind", () => {
		const host = AWS + ".corp";
		const r = scrub(`before ${host} after`);
		expect(r.text).toBe("before [REDACTED_HOST] after");
		expect(r.report).toEqual([{ kind: "HOST", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("finishes scanning a million-character input", () => {
		const text = "a".repeat(1_000_000);
		expect(scrub(text).text).toBe(text);
	});
	it("replaces an AWS access key", () => {
		const r = scrub(`key=${AWS} done`);
		expect(r.text).toBe("key=[REDACTED_AWS_KEY] done");
		expect(r.report).toEqual([{ kind: "AWS_KEY", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("replaces GitHub tokens and counts each one", () => {
		const r = scrub(`a ${GH} b ${GH}`);
		expect(r.text).toBe("a [REDACTED_GH_TOKEN] b [REDACTED_GH_TOKEN]");
		expect(r.report).toEqual([{ kind: "GH_TOKEN", count: 2 }]);
		expect(r.rescan).toBe(0);
	});

	it("replaces a whole private key block", () => {
		const r = scrub(`before\n${KEY_BEGIN}\n${KEY_BODY}\n${KEY_END}\nafter`);
		expect(r.text).toBe("before\n[REDACTED_PRIVATE_KEY]\nafter");
		expect(r.report).toEqual([{ kind: "PRIVATE_KEY", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("replaces a PGP private key block including its armor", () => {
		const begin = "-----BEGIN PGP PRIVATE" + " KEY BLOCK-----";
		const end = "-----END PGP PRIVATE" + " KEY BLOCK-----";
		const input = `${begin}\n${KEY_BODY}\n${end}`;
		const r = scrub(input);
		expect(r.text).toBe("[REDACTED_PRIVATE_KEY]");
		expect(r.rescan).toBe(0);
	});

	it("removes signed and unsigned JWTs at punctuation and path boundaries", () => {
		const header = btoa(JSON.stringify({ alg: "none" })).replace(/=+$/, "");
		for (const signature of ["", "sig"]) {
			const token = [header, "e30", signature].join(".");
			for (const input of [`${token}.`, `/api/${token}/next`]) {
				const r = scrub(input);
				expect(r.report).toEqual([{ kind: "JWT", count: 1 }]);
				expect(r.text).not.toContain(token);
				expect(r.rescan).toBe(0);
			}
		}
	});

	it("detects an email following a colon", () => {
		const email = "person" + "@example.com";
		const r = scrub(`mailto:${email}`);
		expect(r.text).toBe("mailto:[REDACTED_EMAIL]");
		expect(r.rescan).toBe(0);
	});

	it("removes multiline quoted credentials without re-detecting the result", () => {
		for (const quote of ['"', "'"]) {
			const r = scrub(`PRIVATE_KEY=${quote}${KEY_BEGIN}\n${KEY_BODY}\n${KEY_END}${quote}`);
			expect(r.text).not.toContain(KEY_BODY);
			expect(r.rescan).toBe(0);
			expect(scrub(r.text).report).toEqual([]);
		}
	});

	it("removes a complete authorization header containing a token", () => {
		const r = scrub(`Authorization: Bearer ${RANDOM}`);
		expect(r.text).toBe("[REDACTED_AUTHORIZATION]");
		expect(r.rescan).toBe(0);
	});

	it("counts a new detection exposed by replacement", () => {
		const r = scrub(RANDOM + "KEY=" + AWS);
		expect(r.report).toEqual([{ kind: "AWS_KEY", count: 1 }]);
		expect(r.rescan).toBe(1);
	});

	it("merges partially overlapping email and host matches", () => {
		const r = scrub("user" + "@db.internal.corp");
		expect(r.text).toBe("[REDACTED_EMAIL]");
		expect(r.report).toEqual([{ kind: "EMAIL", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("extends a private key match to cover an overlapping secret", () => {
		const input = `${KEY_BEGIN}\n${KEY_BODY}\n${KEY_END}${RANDOM}`;
		const r = scrub(input);
		expect(r.text).toBe("[REDACTED_PRIVATE_KEY]");
		expect(r.rescan).toBe(0);
	});

	it("leaves a low-entropy alphanumeric string unchanged", () => {
		const lowEntropy = "a1".repeat(15);
		expect(scrub(lowEntropy).report).toEqual([]);
	});

	it("removes URL userinfo passwords", () => {
		const password = "short" + "pass";
		const r = scrub(`https://user:${password}@example.com/path`);
		expect(r.text).toBe("https://user:[REDACTED_URL_USERINFO]@example.com/path");
		expect(r.report).toEqual([{ kind: "URL_USERINFO", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("replaces a truncated private key block up to the end of the text", () => {
		const r = scrub(`${KEY_BEGIN}\n${KEY_BODY}`);
		expect(r.text).toBe("[REDACTED_PRIVATE_KEY]");
		expect(r.rescan).toBe(0);
	});

	it.each(["build-01.corp", "build-01.local", "db.internal.corp", "internal.corp.local", "nas.local", "Db-2.INTERNAL"])(
		"replaces internal host %s",
		(host) => {
			const r = scrub(`ping ${host} now`);
			expect(r.text).toBe("ping [REDACTED_HOST] now");
			expect(r.report).toEqual([{ kind: "HOST", count: 1 }]);
			expect(r.rescan).toBe(0);
		},
	);

	it("replaces a high-entropy string", () => {
		const r = scrub(`token: ${RANDOM}`);
		expect(r.text).toBe("token: [REDACTED_SECRET]");
		expect(r.report).toEqual([{ kind: "SECRET", count: 1 }]);
		expect(r.rescan).toBe(0);
	});

	it("reports kinds in detector order with counts", () => {
		const r = scrub(`${AWS} a.corp b.corp ${GH}`);
		expect(r.report).toEqual([
			{ kind: "AWS_KEY", count: 1 },
			{ kind: "GH_TOKEN", count: 1 },
			{ kind: "HOST", count: 2 },
		]);
	});

	it("is idempotent", () => {
		const once = scrub(`${AWS} nas.local`);
		const twice = scrub(once.text);
		expect(twice.text).toBe(once.text);
		expect(twice.report).toEqual([]);
	});
});

describe("scrub false positives", () => {
	const untouched = [
		"Linking fails with `cannot find -lssl` when pkg-config is missing.",
		"+ nativeBuildInputs = [ pkg-config ];\n+ buildInputs = [ openssl ];",
		'stdenv.mkDerivation { pname = "hello"; version = "1.0"; }',
		"see https://nixos.org/manual/nixpkgs/stable/#sec-using-stdenv",
		"cp .env.local src/config.local.json",
		"/nix/store/0c7q1v8z3b5n9m2k4h6j8f0d2s4a6g8l-openssl-3.0.13-dev/include",
		"theVeryLongCamelCaseIdentifierWithoutDigits",
		"Read app.config.value and use version 123.4.5.",
		"react-dom@19.3.1_react@19.3.1",
		"commit " + "ab12cd34".repeat(5),
		"a1".repeat(20),
		"Contact the on-call engineer before 10:00 on Monday.",
	];

	it.each(untouched)("leaves %j unchanged", (text) => {
		const r = scrub(text);
		expect(r.text).toBe(text);
		expect(r.report).toEqual([]);
		expect(r.rescan).toBe(0);
	});

	it("leaves the demo diff unchanged", () => {
		const diff = buildDemoSessionLog()
			.split("\n")
			.filter((l) => /^[+-]/.test(l))
			.join("\n");
		expect(scrub(diff).text).toBe(diff);
	});

	it("does not re-detect its own placeholders", () => {
		const r = scrub("[REDACTED_AWS_KEY] [REDACTED_HOST] [REDACTED_GH_TOKEN]");
		expect(r.report).toEqual([]);
		expect(r.rescan).toBe(0);
	});
});

describe("demo session log (T8 completion)", () => {
	it("finds exactly the 3 planted secrets and rescans to 0", () => {
		const r = scrub(buildDemoSessionLog());
		expect(r.report).toEqual([
			{ kind: "AWS_KEY", count: 1 },
			{ kind: "GH_TOKEN", count: 1 },
			{ kind: "HOST", count: 1 },
		]);
		expect(r.report.reduce((n, i) => n + i.count, 0)).toBe(DEMO_SECRET_COUNT);
		expect(r.rescan).toBe(0);
		expect(r.text).toContain("[REDACTED_AWS_KEY]");
		expect(r.text).toContain("[REDACTED_HOST]");
		expect(r.text).toContain("[REDACTED_GH_TOKEN]");
	});

	it("keeps the failures and the fix diff readable", () => {
		const log = buildDemoSessionLog();
		expect(log.match(/FAIL/g)).toHaveLength(2);
		const r = scrub(log);
		expect(r.text).toContain("attempt 3: OK");
		expect(r.text).toContain("+ nativeBuildInputs = [ pkg-config ];");
		expect(r.text).toContain("+ buildInputs = [ openssl ];");
	});
});

describe("demo memory pages", () => {
	it("match the fixed data ids, order and expertise flags", () => {
		expect(demoMemoryPages.map((p) => p.id)).toEqual(fixtures.memoryPages.map((p) => p.id));
		for (const [i, fx] of fixtures.memoryPages.entries()) {
			expect(demoMemoryPages[i].keep).toBe(fx.expertise);
			expect(demoMemoryPages[i].class === "expertise").toBe(fx.expertise);
		}
	});

	it("cover personal, pii and secret classes and need no scrubbing", () => {
		const classes = demoMemoryPages.map((p) => p.class);
		for (const c of ["personal", "pii", "secret"] as const) expect(classes).toContain(c);
		for (const p of demoMemoryPages) expect(scrub(p.markdown).report).toEqual([]);
		expect(scrub(JSON.stringify(demoMemoryPages)).report).toEqual([]);
	});
});
