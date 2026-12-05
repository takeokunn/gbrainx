import { describe, expect, it } from 'vitest';
import { classify, createPack, distill, parse, rescan, scrubDetailed } from '../src';

describe('paths, slugs and secrets', () => {
  it('preserves path-shaped text, slug metadata and wikilinks', () => {
    const slug = 'maintaining-reliable-application-deployments';
    const sections = ['symptom', 'cause', 'fix', 'avoid', 'verify'].map((heading) => `## ${heading}\nReview the deployment process.`).join('\n\n');
    const text = `---\nraw_source: /workspace/knowledge/${slug}.md\n---\n# ${slug}\nSee [[${slug}]], [[companion]] and /workspace/project/${slug}.md\n\n${sections}`;
    const pages = parse([{ name: `${slug}.md`, markdown: text }, { name: 'companion.md', markdown: `See [[${slug}]].` }]);
    const [page] = pages;
    expect(classify(page)).toBe('expertise');
    expect(page.keep).toBe(true);
    const scrubbed = scrubDetailed(text);
    expect(scrubbed.markdown).toBe(text.replace(`/workspace/knowledge/${slug}.md`, '[REDACTED_SOURCE_1]'));
    expect(scrubbed.remaining).toBe(0);
    const errorSignatures = ['deploy failed', 'deployment retry', 'release error'];
    const pack = createPack(pages, { title: slug, version: 'v1', domain: 'ops', errorSignatures, eval: { without: 'failed', with: 'passed', recorded: true }, createdAt: '2026-01-01', staticEvaluation: { distilled: { ...distill(pages), errorSignatures }, testNames: ['isolated evaluation case'], testCode: [], keywords: ['## symptom', '## cause'] } });
    expect(pack.pages[0].markdown).toContain(`[[${slug}]]`);
    expect(pack.markdown).not.toContain(`/workspace/knowledge/${slug}.md`);
  });

  it('anonymizes home prefixes while preserving the path and repeated secret labels', () => {
    const token = 'gh' + 'p_' + 'Q'.repeat(20);
    const input = `/${'Us' + 'ers'}/example/projects/readme.md /${'ho' + 'me'}/example/project/readme.md C:\\${'Us' + 'ers'}\\example\\project\\readme.md ${token} ${token}`;
    const result = scrubDetailed(input);
    expect(result.markdown).toBe('~/projects/readme.md ~/project/readme.md ~/project\\readme.md [REDACTED_GITHUB_TOKEN_1] [REDACTED_GITHUB_TOKEN_1]');
    expect(result.scrubbed).toEqual(expect.arrayContaining([{ kind: 'HOME_PATH', count: 3 }, { kind: 'GITHUB_TOKEN', count: 2 }]));
    expect(result.remaining).toBe(0);
    expect(rescan(result.markdown)).toBe(0);
  });

  it('continues to detect random-looking base64, hex and hyphenated tokens', () => {
    const samples = ['Zz9KpQ4T/v8Mb2NwR6xY1dAe', 'a7b4c6d9/e5f8g2h1/j3k0m5n7', 'abcdefghij0123456789/klmnopqrst9876543210', 'a91f37c2e80b45d619f3a7c2'];
    for (const sample of samples) {
      const result = scrubDetailed(sample);
      expect(result.markdown).not.toContain(sample);
      expect(result.scrubbed.some(({ kind }) => kind === 'ENTROPY')).toBe(true);
      expect(result.remaining).toBe(0);
    }
    const key = 'sk-' + 'Aa9Bc8De7Fg6Hi5Jk4Lm3No2';
    const path = scrubDetailed(`/workspace/config/${key}`);
    expect(path.markdown).not.toContain(key);
    expect(path.scrubbed).toContainEqual({ kind: 'API_KEY', count: 1 });
    expect(path.remaining).toBe(0);
  });

  it('preserves paths containing numeric and UUID-shaped segments', () => {
    const id = '12345678' + '-1234-1234-1234-' + '123456789abc';
    const value = `/archive/2026-12-notes/2025-07-maintaining-service-2a4b5c-release-${id}/readme.md`;
    expect(scrubDetailed(value).markdown).toBe(value);
    expect(rescan(value)).toBe(0);
  });
});
