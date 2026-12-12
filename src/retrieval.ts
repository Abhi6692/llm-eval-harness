import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A deliberately simple keyword retriever, so the demo RAG app has no extra infrastructure.
 * Documents are split into chunks on Markdown headings; chunks are scored by term overlap.
 */
export interface Chunk {
  source: string;
  heading: string;
  text: string;
}

const STOPWORDS = new Set(
  'a an and are as at be by can do does for from how i if in is it me my of on or the to what when where which who why with you your'.split(' '),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/** Tiny suffix stemmer so "claims"/"claim" and "expenses"/"expense" match. */
export function stem(t: string): string {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

export function loadKnowledgeBase(dir: string): Chunk[] {
  const files = readdirSync(dir)
    .map((f) => join(dir, f))
    .filter((f) => statSync(f).isFile() && /\.(md|txt)$/i.test(f));

  const chunks: Chunk[] = [];
  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const parts = raw.split(/^(?=#{1,3} )/m);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const heading = trimmed.split('\n')[0].replace(/^#+\s*/, '');
      chunks.push({ source: file, heading, text: trimmed });
    }
  }
  return chunks;
}

/**
 * Rank chunks for a query.
 * minCoverage: the share of the query's content words a chunk must contain to count as relevant (0..1).
 * Too low and the bot "answers" from loosely related text, a classic source of RAG hallucinations.
 */
export function retrieve(chunks: Chunk[], query: string, k = 2, minCoverage = 0): Chunk[] {
  const q = new Set(tokenize(query));
  if (q.size === 0) return [];
  return chunks
    .map((c) => {
      const words = new Set(tokenize(c.text));
      const matched = [...q].filter((t) => words.has(t));
      const headingHits = tokenize(c.heading).filter((t) => q.has(t)).length;
      return { c, coverage: matched.length / q.size, score: matched.length + headingHits * 3 };
    })
    .filter((x) => x.score > 0 && x.coverage >= minCoverage)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.c);
}
