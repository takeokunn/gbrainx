export type PageClass = 'expertise' | 'personal' | 'customer' | 'secret';
export type Page = { id: string; title: string; markdown: string; links: string[]; class: PageClass; keep: boolean };
export type Pack = {
  id: string; title: string; version: string; domain: string;
  errorSignatures: string[]; nodes: string[]; markdown: string;
  scrubbed: { kind: string; count: number }[];
  eval: { without: string; with: string; recorded: true };
  priceUsd: number; author: 'you' | 'seed'; createdAt: string;
};
export type Tx = {
  id: string; packId: string; at: string; amountUsd: number; authorUsd: number; feeUsd: number;
  via: 'web' | 'mcp'; result: 'running' | 'solved' | 'unsolved'; pagesUsed: string[];
};
export type Session = { id: string; startedAt: string; spentUsd: number; calls: { tool: 'search' | 'buy' | 'load'; at: string; summary: string }[] };
export type Store = {
  version: 1; brain: { pages: Page[] }; packs: Pack[];
  wallet: { buyerUsd: number; perPurchaseCapUsd: number; sessionCapUsd: number };
  ledger: Tx[]; sessions: Session[];
};

const rules: { kind: string; pattern: RegExp }[] = [
  { kind: 'STRIPE_KEY', pattern: /sk_(?:live|test)_[0-9A-Za-z]{8,}/g },
  { kind: 'AWS_KEY', pattern: /AKIA[0-9A-Z]{16}/g },
  { kind: 'GITHUB_TOKEN', pattern: /gh[pousr]_[0-9A-Za-z]{20,}/g },
  { kind: 'JWT', pattern: /eyJ[\w-]+\.[\w-]+\.[\w-]+/g },
  { kind: 'EMAIL', pattern: /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g },
  { kind: 'HOST', pattern: /[\w.-]+\.(?:local|internal|corp)\b/gi },
  { kind: 'IP', pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
];

export function scrub(markdown: string): { markdown: string; scrubbed: { kind: string; count: number }[]; remaining: number } {
  const scrubbed: { kind: string; count: number }[] = [];
  for (const { kind, pattern } of rules) {
    let count = 0;
    markdown = markdown.replace(pattern, () => { count++; return `[REDACTED_${kind}]`; });
    if (count) scrubbed.push({ kind, count });
  }
  const remaining = rules.reduce((sum, { pattern }) => sum + [...markdown.matchAll(pattern)].length, 0);
  return { markdown, scrubbed, remaining };
}

export function classify(page: Page): PageClass {
  if (scrub(page.markdown).scrubbed.length) return 'secret';
  if (/^customer-/i.test(page.id) || /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/.test(page.markdown) || /(?:\+?\d[\d ()-]{7,}\d)/.test(page.markdown)) return 'customer';
  if (/standup|1on1|oncall|retro|休暇/i.test(`${page.id}\n${page.markdown}`)) return 'personal';
  return 'expertise';
}

export function parse(files: { name: string; markdown: string }[]): Page[] {
  return files.filter(({ name }) => /\.md$/i.test(name)).map(({ name, markdown }) => {
    const id = name.split(/[\\/]/).pop()!.replace(/\.md$/i, '');
    const title = /^#\s+(.+)$/m.exec(markdown)?.[1].trim() || id;
    const links = [...markdown.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((match) => match[1].trim());
    const page: Page = { id, title, markdown, links, class: 'expertise', keep: true };
    page.class = classify(page);
    page.keep = page.class === 'expertise';
    return page;
  });
}

export type PackInput = { title: string; version: string; domain: string; errorSignatures: string[]; eval: Pack['eval']; priceUsd?: number; author?: Pack['author']; createdAt: string };
export function createPack(pages: Page[], input: PackInput): Pack {
  const signatures = input.errorSignatures.map((value) => value.trim()).filter(Boolean);
  if (!signatures.length) throw new Error('At least one error signature is required');
  const id = input.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!id) throw new Error('A title that produces an id is required');
  const priceUsd = input.priceUsd ?? 0.5;
  if (!Number.isFinite(priceUsd) || priceUsd < 0) throw new Error('Invalid price');
  const kept = pages.filter((page) => page.keep);
  const metadata = [input.title, input.version, input.domain, ...input.errorSignatures, input.eval.without, input.eval.with, input.createdAt, ...kept.map((page) => page.id)];
  if (metadata.some((value) => scrub(value).scrubbed.length > 0)) throw new Error('Sensitive data in pack metadata');
  const byId = new Map(kept.map((page) => [page.id, page]));
  const ordered: Page[] = [];
  const visited = new Set<string>();
  function visit(page: Page): void {
    if (visited.has(page.id)) return;
    visited.add(page.id); ordered.push(page);
    for (const link of page.links) { const next = byId.get(link); if (next) visit(next); }
  }
  for (const page of kept) visit(page);
  const source = ordered.map((page) => `## [[${page.id}]]\n\n${page.markdown}`).join('\n\n');
  const result = scrub(`${source}\n\n## Sources\n\n${ordered.map((page) => `- [[${page.id}]]`).join('\n')}`);
  if (result.remaining) throw new Error('Sensitive data remains after scrubbing');
  return { id, title: input.title, version: input.version, domain: input.domain, errorSignatures: signatures, nodes: ordered.map((page) => page.id), markdown: result.markdown, scrubbed: result.scrubbed, eval: input.eval, priceUsd, author: input.author ?? 'you', createdAt: input.createdAt };
}

function words(text: string): Set<string> {
  return new Set((text.toLowerCase().replace(/\S*[\\/]\S*/g, ' ').match(/[a-z]+/g) ?? []));
}
function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection++;
  return intersection / (a.size + b.size - intersection);
}
export function search(query: string, packs: Pack[]): { pack: Pack; score: number }[] {
  const queryWords = words(query);
  return packs.map((pack) => ({ pack, score: Math.max(0, ...[...pack.errorSignatures, pack.title, ...pack.nodes].map((value) => similarity(queryWords, words(value)))) }))
    .filter(({ score }) => score >= 0.2).sort((a, b) => b.score - a.score).slice(0, 5);
}

const cents = (value: number): number => Math.round(value * 100);
export function purchase(store: Store, packId: string, sessionId: string, via: 'web' | 'mcp', at: string, txId: string): { ok: true; store: Store; tx: Tx } | { ok: false; reason: string } {
  const pack = store.packs.find((item) => item.id === packId);
  if (!pack) return { ok: false, reason: 'Pack not found' };
  const session = store.sessions.find((item) => item.id === sessionId);
  if (session?.calls.some((call) => call.tool === 'buy' && call.summary === packId)) return { ok: false, reason: 'Pack already purchased in this session' };
  const price = cents(pack.priceUsd);
  if (!Number.isFinite(price) || price < 0) return { ok: false, reason: 'Invalid price' };
  if (price > cents(store.wallet.perPurchaseCapUsd)) return { ok: false, reason: 'Per-purchase cap exceeded' };
  if (price + cents(session?.spentUsd ?? 0) > cents(store.wallet.sessionCapUsd)) return { ok: false, reason: 'Session cap exceeded' };
  if (price > cents(store.wallet.buyerUsd)) return { ok: false, reason: 'Insufficient balance' };
  const author = Math.round(price * 0.9);
  const tx: Tx = { id: txId, packId, at, amountUsd: price / 100, authorUsd: author / 100, feeUsd: (price - author) / 100, via, result: 'running', pagesUsed: [] };
  const updatedSession: Session = { ...(session ?? { id: sessionId, startedAt: at, spentUsd: 0, calls: [] }), spentUsd: (cents(session?.spentUsd ?? 0) + price) / 100, calls: [...(session?.calls ?? []), { tool: 'buy', at, summary: packId }] };
  return { ok: true, tx, store: { ...store, wallet: { ...store.wallet, buyerUsd: (cents(store.wallet.buyerUsd) - price) / 100 }, ledger: [...store.ledger, tx], sessions: [...store.sessions.filter((item) => item.id !== sessionId), updatedSession] } };
}

export function createInitialStore(): Store {
  const common = { scrubbed: [], eval: { without: 'Not recorded', with: 'Not recorded', recorded: true as const }, author: 'seed' as const, createdAt: '2026-01-01T00:00:00.000Z' };
  return { version: 1, brain: { pages: [] }, wallet: { buyerUsd: 10, perPurchaseCapUsd: 1, sessionCapUsd: 3 }, ledger: [], sessions: [], packs: [
    { ...common, id: 'stripe-webhook-signature-errors', title: 'Stripe Webhook Signature Errors', version: 'v3', domain: 'payments', errorSignatures: ['webhook signature verification failed', 'raw body parsing'], nodes: ['stripe-webhook-signature', 'raw-body-parsing'], markdown: 'Verify the webhook signature against the raw request body.', priceUsd: 0.5 },
    { ...common, id: 'postgres-zero-downtime-migrations', title: 'Postgres Zero-Downtime Migrations', version: 'v2', domain: 'data', errorSignatures: ['database migration downtime', 'add column safely'], nodes: ['pg-add-column-safely'], markdown: 'Add columns in stages and migrate data before enforcing constraints.', priceUsd: 0.8 },
  ] };
}

export function createSkillMarkdown(pack: Pack): string {
  const suffix = ' のときに使う。';
  const prefix = `${pack.domain} の専門知識。`;
  if (prefix.length + suffix.length > 1000) throw new Error('Domain is too long');
  const description = prefix + pack.errorSignatures.slice(0, 2).join('、').slice(0, 1000 - prefix.length - suffix.length) + suffix;
  return `---\nname: ${JSON.stringify(pack.id)}\ndescription: ${JSON.stringify(description)}\n---\n\n${pack.markdown}\n`;
}

function utf8(value: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of value) {
    let code = char.codePointAt(0)!;
    if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return new Uint8Array(bytes);
}
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320); }
  return (crc ^ 0xffffffff) >>> 0;
}
export function createSkillZip(pack: Pack): Uint8Array {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pack.id)) throw new Error('Invalid pack id');
  const name = utf8(`.claude/skills/${pack.id}/SKILL.md`);
  const content = utf8(createSkillMarkdown(pack));
  if (name.length > 0xffff || content.length > 0xffffffff - name.length - 76) throw new Error('Skill is too large for ZIP');
  const localSize = 30 + name.length + content.length;
  const centralSize = 46 + name.length;
  const zip = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(zip.buffer);
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  const crc = crc32(content);
  u32(0, 0x04034b50); u16(4, 20); u16(6, 0x800); u32(14, crc); u32(18, content.length); u32(22, content.length); u16(26, name.length);
  zip.set(name, 30); zip.set(content, 30 + name.length);
  const c = localSize;
  u32(c, 0x02014b50); u16(c + 4, 20); u16(c + 6, 20); u16(c + 8, 0x800); u32(c + 16, crc); u32(c + 20, content.length); u32(c + 24, content.length); u16(c + 28, name.length); zip.set(name, c + 46);
  const e = c + centralSize;
  u32(e, 0x06054b50); u16(e + 8, 1); u16(e + 10, 1); u32(e + 12, centralSize); u32(e + 16, localSize);
  return zip;
}
