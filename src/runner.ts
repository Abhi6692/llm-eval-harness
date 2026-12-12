import type { CaseResult, Dataset, EvalCase, Judge, Provider, Report, RunResult } from './types.js';
import { evaluate } from './assertions/index.js';
import { consistent } from './assertions/deterministic.js';

export interface RunOptions {
  provider: Provider;
  judge?: Judge;
  repeats?: number;
  concurrency?: number;
  onCaseDone?: (r: CaseResult) => void;
}

export async function runDataset(dataset: Dataset, opts: RunOptions): Promise<Report> {
  const started = Date.now();
  const results = await mapLimit(dataset.cases, opts.concurrency ?? 4, async (c) => {
    const r = await runCase(c, opts);
    opts.onCaseDone?.(r);
    return r;
  });

  const byCategory: Report['byCategory'] = {};
  for (const r of results) {
    const b = (byCategory[r.category] ??= { total: 0, passed: 0 });
    b.total++;
    if (r.pass) b.passed++;
  }
  const passed = results.filter((r) => r.pass).length;

  return {
    dataset: dataset.name,
    provider: opts.provider.id,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    total: results.length,
    passed,
    failed: results.length - passed,
    passRate: results.length ? passed / results.length : 0,
    byCategory,
    cases: results,
  };
}

export async function runCase(c: EvalCase, opts: RunOptions): Promise<CaseResult> {
  const repeats = Math.max(1, c.repeats ?? opts.repeats ?? 1);
  const runs: RunResult[] = [];

  for (let attempt = 1; attempt <= repeats; attempt++) {
    try {
      const res = await opts.provider.call(c.input);
      const assertions = [];
      for (const a of c.assertions) {
        const r = await evaluate(a, res, c.input, opts.judge);
        if (r) assertions.push(r);
      }
      runs.push({ attempt, output: res.output, latencyMs: res.latencyMs, context: res.context, assertions });
    } catch (err) {
      runs.push({ attempt, output: '', latencyMs: 0, assertions: [], error: (err as Error).message });
    }
  }

  const aggregate = c.assertions
    .filter((a): a is Extract<typeof a, { type: 'consistent' }> => a.type === 'consistent')
    .map((a) => consistent(runs.filter((r) => !r.error).map((r) => r.output), a.minSimilarity));

  const pass =
    runs.every((r) => !r.error && r.assertions.every((a) => a.pass)) && aggregate.every((a) => a.pass);

  return { id: c.id, category: c.category, input: c.input, description: c.description, pass, runs, aggregate };
}

/** Run async work with bounded concurrency, preserving input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}
