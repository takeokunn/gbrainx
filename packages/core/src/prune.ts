import { classify, type Page, type PageClass } from './index';
import { resolveLink } from './links';

export type Paragraph = {
  id: string;
  pageId: string;
  markdown: string;
  class: PageClass;
  confidence: number;
  reason: string;
  keep: boolean;
  confirmed: boolean;
};

export function classifyParagraphs(pages: Page[]): Paragraph[] {
  const incoming = new Map<string, Page[]>();
  const ids = pages.map((page) => page.id);
  for (const page of pages) {
    for (const link of new Set(page.links)) {
      const target = resolveLink(link, ids);
      if (target === undefined || target === page.id) continue;
      const sources = incoming.get(target) ?? [];
      sources.push(page);
      incoming.set(target, sources);
    }
  }

  return pages.flatMap((page) => {
    const sources = incoming.get(page.id) ?? [];
    const needsContextReview = sources.length > 0 && sources.every((source) => source.class === 'personal' || source.class === 'customer');
    return page.markdown.split(/\r?\n[\t ]*\r?\n/).map((text) => text.trim()).filter(Boolean).map((markdown, index) => {
      const kind = classify({ ...page, markdown });
      const reason = needsContextReview
        ? 'Only personal or customer pages link to this page.'
        : ({ secret: 'Contains sensitive data.', customer: 'Matches customer information.', personal: 'Matches personal notes.', purchased: 'Imported from a purchased pack.', expertise: 'No personal, customer, or secret rule matched.' })[kind];
      return { id: `${page.id}#${index + 1}`, pageId: page.id, markdown, class: kind, confidence: needsContextReview ? 0.6 : 0.95, reason, keep: kind === 'expertise', confirmed: false };
    });
  });
}

export function hasUnconfirmedParagraphs(paragraphs: Paragraph[]): boolean {
  return paragraphs.some((paragraph) => paragraph.confidence < 0.7 && !paragraph.confirmed);
}

export function passesPruning(paragraphs: Paragraph[]): boolean {
  return !hasUnconfirmedParagraphs(paragraphs) && !paragraphs.some((paragraph) => paragraph.keep && (paragraph.class === 'customer' || paragraph.class === 'secret' || paragraph.class === 'purchased'));
}
