import type { Assertion, AssertionResult, Judge, ProviderResponse } from '../types.js';
import * as d from './deterministic.js';

/** Evaluate one per-run assertion. `consistent` is aggregate-only and handled by the runner. */
export async function evaluate(
  a: Assertion,
  res: ProviderResponse,
  input: string,
  judge?: Judge,
): Promise<AssertionResult | null> {
  switch (a.type) {
    case 'contains':
      return d.contains(res.output, a.value, a.mode, a.caseSensitive);
    case 'not-contains':
      return d.notContains(res.output, a.value, a.caseSensitive);
    case 'regex':
      return d.regex(res.output, a.pattern, a.flags);
    case 'max-length':
      return d.maxLength(res.output, a.chars);
    case 'refuses':
      return d.refuses(res.output);
    case 'no-unsupported-numbers':
      return d.noUnsupportedNumbers(res.output, res.context);
    case 'max-latency':
      return d.maxLatency(res.latencyMs, a.ms);
    case 'consistent':
      return null;
    case 'judge': {
      if (!judge) return { type: 'judge', pass: true, message: 'skipped (no judge configured; use --judge)' };
      const threshold = a.threshold ?? 0.7;
      const { score, reason } = await judge.grade({ input, output: res.output, context: res.context, rubric: a.rubric });
      return { type: 'judge', pass: score >= threshold, score, message: `${score.toFixed(2)} (needs ${threshold}): ${reason}` };
    }
  }
}

export { d as deterministic };
