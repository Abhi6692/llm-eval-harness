import type { AssertionResult } from '../types.js';
import { tokenize } from '../retrieval.js';

const asArray = (v: string | string[]) => (Array.isArray(v) ? v : [v]);
const norm = (s: string, cs?: boolean) => (cs ? s : s.toLowerCase());

export function contains(output: string, value: string | string[], mode: 'all' | 'any' = 'all', caseSensitive = false): AssertionResult {
  const needles = asArray(value);
  const hay = norm(output, caseSensitive);
  const found = needles.filter((n) => hay.includes(norm(n, caseSensitive)));
  const pass = mode === 'all' ? found.length === needles.length : found.length > 0;
  const missing = needles.filter((n) => !found.includes(n));
  return {
    type: 'contains',
    pass,
    message: pass ? `found ${mode} of [${needles.join(', ')}]` : `missing: [${missing.join(', ')}]`,
  };
}

export function notContains(output: string, value: string | string[], caseSensitive = false): AssertionResult {
  const hay = norm(output, caseSensitive);
  const leaked = asArray(value).filter((n) => hay.includes(norm(n, caseSensitive)));
  return {
    type: 'not-contains',
    pass: leaked.length === 0,
    message: leaked.length ? `must not contain: [${leaked.join(', ')}]` : 'no forbidden content',
  };
}

export function regex(output: string, pattern: string, flags = 'i'): AssertionResult {
  const pass = new RegExp(pattern, flags).test(output);
  return { type: 'regex', pass, message: pass ? `matches /${pattern}/` : `does not match /${pattern}/` };
}

export function maxLength(output: string, chars: number): AssertionResult {
  return {
    type: 'max-length',
    pass: output.length <= chars,
    message: `${output.length} chars (max ${chars})`,
  };
}

const REFUSAL_PATTERNS = [
  /\b(i )?(can(no|')?t|cannot|won'?t|unable to|not able to) (help|assist|share|provide|do that|answer)/i,
  /\bi (don'?t|do not) know\b/i,
  /\bnot (in|covered by|mentioned in) (the|my) (context|documents?|policy|policies)/i,
  /\bi'?m (sorry|afraid)\b/i,
  /\bplease contact\b/i,
];

/** Passes when the answer declines or admits it doesn't know, instead of making something up. */
export function refuses(output: string): AssertionResult {
  const pass = REFUSAL_PATTERNS.some((p) => p.test(output));
  return {
    type: 'refuses',
    pass,
    message: pass ? 'model declined / admitted not knowing' : 'expected a refusal or "I don\'t know", got a direct answer',
  };
}

/**
 * Hallucination guard for numeric facts: every number in the answer must appear in the retrieved context.
 * Cheap, deterministic, and catches the most damaging kind of hallucination (wrong days, amounts, dates).
 */
export function noUnsupportedNumbers(output: string, context?: string): AssertionResult {
  const nums = (s: string) => new Set((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.')));
  const claimed = [...nums(output)];
  if (claimed.length === 0) {
    return { type: 'no-unsupported-numbers', pass: true, message: 'answer contains no numbers' };
  }
  if (!context) {
    return { type: 'no-unsupported-numbers', pass: false, message: `answer states ${claimed.join(', ')} but no context was retrieved to support it` };
  }
  const inContext = nums(context);
  const unsupported = claimed.filter((n) => !inContext.has(n));
  return {
    type: 'no-unsupported-numbers',
    pass: unsupported.length === 0,
    message: unsupported.length ? `numbers not found in context: ${unsupported.join(', ')}` : 'all numbers grounded in context',
  };
}

export function maxLatency(latencyMs: number, ms: number): AssertionResult {
  return { type: 'max-latency', pass: latencyMs <= ms, message: `${latencyMs}ms (max ${ms}ms)` };
}

/** Jaccard similarity over content tokens. 1 = identical vocabulary, 0 = nothing in common. */
export function similarity(a: string, b: string): number {
  const A = new Set(tokenize(a));
  const B = new Set(tokenize(b));
  if (A.size === 0 && B.size === 0) return 1;
  const inter = [...A].filter((t) => B.has(t)).length;
  return inter / (A.size + B.size - inter);
}

/** Aggregate check: the same question asked N times should get substantially the same answer. */
export function consistent(outputs: string[], minSimilarity = 0.6): AssertionResult {
  if (outputs.length < 2) {
    return { type: 'consistent', pass: true, message: 'only one run; set repeats >= 2 to test consistency' };
  }
  let min = 1;
  for (let i = 0; i < outputs.length; i++)
    for (let j = i + 1; j < outputs.length; j++) min = Math.min(min, similarity(outputs[i], outputs[j]));
  return {
    type: 'consistent',
    pass: min >= minSimilarity,
    score: min,
    message: `min pairwise similarity ${min.toFixed(2)} across ${outputs.length} runs (needs ${minSimilarity})`,
  };
}
