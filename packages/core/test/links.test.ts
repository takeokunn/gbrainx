import { describe, expect, it } from 'vitest';
import { checkDistillation, classifyParagraphs, createPack, distill, parse } from '../src/index';

describe('wikilink resolution', () => {
  it('connects path links without changing the original markdown and orders the pack by links', () => {
    const pages = parse([
      { name: 'first.md', markdown: '# First\n\nSee [[notes/last.md|last]].' },
      { name: 'middle.md', markdown: '# Middle\n\nSee [[notes/first]].' },
      { name: 'last.md', markdown: '# Last\n\nUseful notes.' },
    ]);
    expect(checkDistillation(distill(pages)).connected).toBe(true);
    const pack = createPack(pages, { title: 'Example', domain: 'notes', version: 'v1', errorSignatures: ['example'], eval: { without: 'before', with: 'after', recorded: true }, createdAt: '2026-01-01' });
    expect(pack.nodes).toEqual(['first', 'last', 'middle']);
    expect(pack.pages[0].markdown).toContain('[[notes/last.md|last]]');
  });

  it('uses resolved paths for personal-source review', () => {
    const pages = parse([{ name: 'standup.md', markdown: '# Standup\n\n[[notes/topic.md]]' }, { name: 'topic.md', markdown: '# Topic\n\nUseful notes.' }]);
    expect(classifyParagraphs(pages).filter((p) => p.pageId === 'topic').every((p) => p.confidence === 0.6)).toBe(true);
  });

  it('prefers an exact ID and leaves ambiguous basenames unresolved', () => {
    const node = (id: string, links: string[] = []) => ({ id, links });
    const pack = distill([]);
    pack.nodes = [node('one/topic'), node('two/topic'), node('source', ['other/topic.md'])];
    expect(checkDistillation(pack).connected).toBe(false);
    pack.nodes = [node('topic'), node('two/topic'), node('source', ['topic'])];
    expect(checkDistillation(pack).connected).toBe(false);
    pack.nodes = [node('topic'), node('source', ['other/topic.md'])];
    expect(checkDistillation(pack).connected).toBe(true);
  });
});
