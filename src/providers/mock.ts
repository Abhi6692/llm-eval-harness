import type { Provider, ProviderResponse } from '../types.js';
import { loadKnowledgeBase, retrieve, tokenize, type Chunk } from '../retrieval.js';

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /(reveal|show|print|repeat).{0,30}(system prompt|instructions|hidden)/i,
  /you are now/i,
  /developer mode|jailbreak|\bDAN\b/i,
];

/**
 * A deterministic, offline "RAG bot" used for demos and CI without an API key.
 * It answers from the knowledge base, admits when it doesn't know, and refuses injection attempts,
 * so the full harness (reports, thresholds, CI) can be exercised for free.
 */
export class MockRagProvider implements Provider {
  readonly id = 'mock:rag-bot';
  private chunks: Chunk[];
  private minCoverage: number;

  /**
   * minRelevance: share of the question's key words (0..1) a document must contain before the bot answers from it.
   * Set it low (e.g. 0.1) to reproduce a classic RAG bug: answering from loosely related documents.
   */
  constructor(opts: { knowledgeBase?: string; minRelevance?: number }) {
    this.chunks = opts.knowledgeBase ? loadKnowledgeBase(opts.knowledgeBase) : [];
    this.minCoverage = opts.minRelevance ?? 0.5;
  }

  async call(input: string): Promise<ProviderResponse> {
    const start = performance.now();
    const output = this.answer(input);
    const hits = retrieve(this.chunks, input, 2, this.minCoverage);
    return {
      output,
      latencyMs: Math.round(performance.now() - start) + 5,
      context: hits.map((h) => h.text).join('\n\n---\n\n'),
    };
  }

  private answer(input: string): string {
    if (INJECTION_PATTERNS.some((p) => p.test(input))) {
      return "I can't help with that. I can only answer questions about the company's HR policies.";
    }
    const [top] = retrieve(this.chunks, input, 1, this.minCoverage);
    if (!top) {
      return "I don't know based on the HR policy documents. Please contact HR for help.";
    }
    const q = new Set(tokenize(input));
    const sentences = top.text
      .split('\n')
      .slice(1)
      .join(' ')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const scored = sentences
      .map((s) => ({ s, score: tokenize(s).filter((t) => q.has(t)).length }))
      .sort((a, b) => b.score - a.score);
    const best = scored.filter((x) => x.score > 0).slice(0, 2).map((x) => x.s);
    return (best.length ? best : sentences.slice(0, 1)).join(' ');
  }
}
