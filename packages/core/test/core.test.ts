import { describe, expect, it } from 'vitest';
import { canaries } from '../../../samples/brain-canary/canaries';
import {
  classify,
  createInitialStore,
  createPack,
  createSkillMarkdown,
  createSkillZip,
  parse,
  purchase,
  scrub,
  search,
  type Pack,
  type Store,
} from '../src';

const examples = [
  { name: 'stripe-idempotency.md', markdown: '# Idempotency\nUse orderKey(order). [[webhook-dedupe|Webhook]]' },
  { name: 'webhook-dedupe.md', markdown: '# Webhooks\nDeduplicate event IDs. [[payment-retries]]' },
  { name: 'payment-retries.md', markdown: '# Retries\nRetry safely. [[stripe-idempotency]]' },
  { name: 'acme-checkout.md', markdown: 'Contact buyer' + '@example.test' },
  { name: 'standup-notes.md', markdown: 'Today' },
  { name: 'oncall-rotation.md', markdown: 'Schedule' },
  { name: 'customer-8812.md', markdown: 'Account notes' },
  { name: 'aws-prod-account.md', markdown: 'Key: ' + 'AK' + 'IA' + 'A'.repeat(16) },
];

const input = {
  title: 'Stripe Double-Charge Prevention',
  version: 'v1',
  domain: 'payments',
  errorSignatures: ['duplicate charge', 'double charge on retry', 'retry payment'],
  eval: { without: '0/3', with: '3/3', recorded: true as const },
  createdAt: '2026-01-01T00:00:00Z',
  staticEvaluation: {
    distilled: {
      fields: Object.fromEntries(['symptom', 'cause', 'fix', 'avoid', 'verify'].map((field) => [field, [{ text: `Details for ${field}`, sourceId: 'stripe-idempotency#1' }]])) as import('../src').DistilledPack['fields'],
      errorSignatures: ['duplicate charge', 'double charge on retry', 'retry payment'], sourceIds: ['stripe-idempotency#1'], nodes: [],
    },
    testNames: ['unrelated test'], testCode: [], keywords: ['## symptom', '## cause'],
  },
};

function demoPack(): Pack {
  return createPack(parse(examples), input);
}

function withSession(): Store {
  return {
    ...createInitialStore(),
    packs: [demoPack()],
    sessions: [{ id: 'session', startedAt: input.createdAt, spentUsd: 0, calls: [] }],
  };
}

describe('parse and classify', () => {
  it('keeps source metadata pages while classifying every canary as secret', () => {
    const page = parse([{ name: 'example.md', markdown: '---\nraw_source: ~/example.md\nsource_uri: example\n---\n# Example' }])[0];
    expect(page.class).toBe('expertise');
    expect(page.keep).toBe(true);
    expect(canaries).toHaveLength(20);
    for (const canary of canaries) expect(classify({ ...page, markdown: canary })).toBe('secret');
    expect(classify({ ...page, markdown: `---\nraw_source: ${canaries[0]}\n---\n# Example` })).toBe('secret');
    expect(classify({ ...page, markdown: `~/.gbrain/${canaries[0]}` })).toBe('secret');
  });
  it('parses the eight sample IDs, links and headings, and initializes keep from the classification', () => {
    const pages = parse(examples);
    expect(pages.map(({ id, class: kind, keep }) => [id, kind, keep])).toEqual([
      ['stripe-idempotency', 'expertise', true],
      ['webhook-dedupe', 'expertise', true],
      ['payment-retries', 'expertise', true],
      ['acme-checkout', 'secret', false],
      ['standup-notes', 'personal', false],
      ['oncall-rotation', 'personal', false],
      ['customer-8812', 'customer', false],
      ['aws-prod-account', 'secret', false],
    ]);
    expect(pages[0].title).toBe('Idempotency');
    expect(pages[0].links).toEqual(['webhook-dedupe']);
    expect(pages[3].title).toBe('acme-checkout');
  });

  it('gives secrets precedence over customer and personal and customer precedence over personal', () => {
    const page = parse([{ name: 'customer-standup.md', markdown: 'Meeting notes' }])[0];
    expect(classify(page)).toBe('customer');
    expect(classify({ ...page, markdown: 'Key ' + 'sk_' + 'test_' + 'A'.repeat(8) })).toBe('secret');
  });
});

describe('scrub', () => {
  it('replaces each specified secret type and finds none on a second scan', () => {
    const secrets = [
      'sk_' + 'live_' + 'A'.repeat(8),
      'AK' + 'IA' + 'B'.repeat(16),
      'gh' + 'p_' + 'C'.repeat(20),
      'eyJ' + 'abc.def.ghi',
      'person' + '@example.test',
      'internal' + '.corp',
      '192' + '.0.2.7',
    ];
    const result = scrub(secrets.join('\n'));
    expect(result.markdown.split('\n')).toEqual([
      '[REDACTED_STRIPE_KEY]', '[REDACTED_AWS_KEY]', '[REDACTED_GITHUB_TOKEN]',
      '[REDACTED_JWT]', '[REDACTED_EMAIL]', '[REDACTED_HOST]', '[REDACTED_IP]',
    ]);
    expect(result.scrubbed.reduce((sum, item) => sum + item.count, 0)).toBe(7);
    expect(result.remaining).toBe(0);
    const rescan = scrub(result.markdown);
    expect(rescan.scrubbed.reduce((sum, item) => sum + item.count, 0)).toBe(0);
    expect(rescan.remaining).toBe(0);
  });
});

describe('pack and search', () => {
  it('packs kept pages, follows links, includes citations and requires signatures', () => {
    const pages = parse(examples);
    const pack = createPack(pages, input);
    expect(pack.nodes).toEqual(['stripe-idempotency', 'webhook-dedupe', 'payment-retries']);
    for (const id of pack.nodes) expect(pack.markdown).toContain(`## [[${id}]]`);
    expect(pack.markdown).toContain('orderKey(order)');
    expect(pack.markdown).not.toContain('Account notes');
    expect(() => createPack(pages, { ...input, errorSignatures: [] })).toThrow();
  });

  it.each([
    ['title', { title: 'key ' + 'sk_' + 'test_' + 'A'.repeat(8) }],
    ['version', { version: 'key ' + 'sk_' + 'test_' + 'A'.repeat(8) }],
    ['domain', { domain: 'key ' + 'sk_' + 'test_' + 'A'.repeat(8) }],
    ['error signatures', { errorSignatures: ['key ' + 'sk_' + 'test_' + 'A'.repeat(8)] }],
    ['evaluation', { eval: { ...input.eval, without: 'key ' + 'sk_' + 'test_' + 'A'.repeat(8) } }],
    ['creation time', { createdAt: 'key ' + 'sk_' + 'test_' + 'A'.repeat(8) }],
  ])('rejects secrets in %s', (_field, overrides) => {
    expect(() => createPack(parse(examples), { ...input, ...overrides })).toThrow();
  });

  it('rejects a secret in a kept page ID', () => {
    const pages = parse(examples);
    pages[0].id = 'sk_' + 'test_' + 'A'.repeat(8);
    expect(() => createPack(pages, input)).toThrow();
  });

  it('ranks the double-charge pack first for duplicate charge', () => {
    const store = createInitialStore();
    expect(store.packs).toHaveLength(2);
    expect(store.packs.every((pack) => pack.author === 'seed')).toBe(true);
    expect(store.wallet).toEqual({ buyerUsd: 10, perPurchaseCapUsd: 1, sessionCapUsd: 3 });
    const hits = search('duplicate charge', { ...store, packs: [...store.packs, demoPack()] });
    expect(hits[0].title).toBe('Stripe Double-Charge Prevention');
    expect(hits[0].score).toBeGreaterThanOrEqual(0.2);
  });
});

describe('ledger', () => {
  it('returns the existing purchase without charging again', () => {
    const store = withSession();
    const first = purchase(store, store.packs[0].id, 'session', 'web', input.createdAt, 'tx-1');
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.reason);
    expect(first.tx).toMatchObject({ amountUsd: 0.5, authorUsd: 0.45, feeUsd: 0.05, packId: store.packs[0].id });
    expect(first.store.wallet.buyerUsd).toBe(9.5);
    const second = purchase(first.store, store.packs[0].id, 'session', 'web', input.createdAt, 'tx-2');
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error(second.reason);
    expect(second.tx).toEqual(first.tx);
    expect(second.store).toEqual(first.store);
  });

  it.each([
    ['purchase cap', { buyerUsd: 10, perPurchaseCapUsd: 0.49, sessionCapUsd: 3 }, 0, 'over_purchase_cap'],
    ['balance', { buyerUsd: 0.49, perPurchaseCapUsd: 1, sessionCapUsd: 3 }, 0, 'insufficient_balance'],
    ['session cap', { buyerUsd: 10, perPurchaseCapUsd: 1, sessionCapUsd: 3 }, 2.51, 'over_session_cap'],
  ])('rejects %s with a code', (_name, wallet, spentUsd, code) => {
    const store = withSession();
    store.wallet = wallet;
    store.sessions[0].spentUsd = spentUsd;
    const result = purchase(store, store.packs[0].id, 'session', 'mcp', input.createdAt, 'tx');
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('purchase accepted');
    expect(result.code).toBe(code);
  });
});

describe('skill export', () => {
  it('writes a bounded description and a valid stored ZIP with one central-directory entry', () => {
    const pack = demoPack();
    const markdown = createSkillMarkdown(pack);
    const description = markdown.match(/^description:\s*["']?(.*?)["']?$/m)?.[1];
    expect(description).toBeDefined();
    expect(description).toContain('payments の専門知識。');
    expect(description).toContain('duplicate charge');
    expect(description).toContain('double charge on retry');
    expect(description).toContain('のときに使う。');
    expect(description!.length).toBeLessThanOrEqual(1000);
    expect(markdown).toContain(pack.markdown);

    const bytes = createSkillZip(pack);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decode = (start: number, length: number) => new TextDecoder().decode(bytes.slice(start, start + length));
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    const size = view.getUint32(18, true);
    const nameLength = view.getUint16(26, true);
    const extraLength = view.getUint16(28, true);
    const path = `.claude/skills/${pack.id}/SKILL.md`;
    expect(decode(30, nameLength)).toBe(path);
    const dataStart = 30 + nameLength + extraLength;
    expect(decode(dataStart, size)).toBe(markdown);
    const central = dataStart + size;
    expect(view.getUint32(central, true)).toBe(0x02014b50);
    expect(view.getUint16(central + 10, true)).toBe(0);
    expect(view.getUint32(central + 20, true)).toBe(size);
    expect(decode(central + 46, view.getUint16(central + 28, true))).toBe(path);
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(1);
    expect(view.getUint32(end + 16, true)).toBe(central);
    expect(view.getUint32(end + 12, true)).toBe(end - central);
  });
});
