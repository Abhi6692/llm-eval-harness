import { describe, expect, it } from 'vitest';
import { runDataset, mapLimit } from '../src/runner.js';
import { validateDataset } from '../src/config.js';
import { parseJudgeResponse } from '../src/assertions/judge.js';
import { toJUnit } from '../src/reporters/junit.js';
import { toHtml } from '../src/reporters/html.js';
import { HttpProvider } from '../src/providers/http.js';
import type { Dataset, Provider } from '../src/types.js';

const echo: Provider = { id: 'echo', call: async (input) => ({ output: `echo: ${input}`, latencyMs: 1, context: input }) };
let n = 0;
const flaky: Provider = { id: 'flaky', call: async () => ({ output: n++ % 2 ? 'the answer is blue sky' : 'completely different words here', latencyMs: 1 }) };

const ds: Dataset = {
  name: 'unit',
  cases: [
    { id: 'pass', category: 'accuracy', input: 'hello', assertions: [{ type: 'contains', value: 'hello' }] },
    { id: 'fail', category: 'format', input: 'hello <b>', assertions: [{ type: 'max-length', chars: 3 }] },
  ],
};

describe('runner', () => {
  it('computes pass rate and per-category stats', async () => {
    const r = await runDataset(ds, { provider: echo });
    expect(r.passed).toBe(1);
    expect(r.passRate).toBe(0.5);
    expect(r.byCategory.format).toEqual({ total: 1, passed: 0 });
  });
  it('fails a case whose repeated answers are inconsistent', async () => {
    const r = await runDataset(
      { name: 'c', cases: [{ id: 'c', category: 'consistency', input: 'q', repeats: 2, assertions: [{ type: 'consistent', minSimilarity: 0.6 }] }] },
      { provider: flaky },
    );
    expect(r.cases[0].runs).toHaveLength(2);
    expect(r.cases[0].pass).toBe(false);
  });
  it('records provider errors as failures instead of crashing', async () => {
    const broken: Provider = { id: 'x', call: async () => { throw new Error('timeout'); } };
    const r = await runDataset(ds, { provider: broken });
    expect(r.passed).toBe(0);
    expect(r.cases[0].runs[0].error).toBe('timeout');
  });
  it('mapLimit keeps order', async () => {
    expect(await mapLimit([3, 1, 2], 2, async (x) => x * 2)).toEqual([6, 2, 4]);
  });
});

describe('config validation', () => {
  it('rejects unknown categories and duplicate ids', () => {
    expect(() => validateDataset({ name: 'x', cases: [{ id: 'a', category: 'nope' as never, input: 'q', assertions: [{ type: 'refuses' }] }] })).toThrow(/category/);
    const c = { id: 'a', category: 'accuracy' as const, input: 'q', assertions: [{ type: 'refuses' as const }] };
    expect(() => validateDataset({ name: 'x', cases: [c, c] })).toThrow(/duplicate/);
  });
});

describe('judge parsing', () => {
  it('reads JSON even when wrapped in prose or fences', () => {
    expect(parseJudgeResponse('```json\n{"score": 0.8, "reason": "ok"}\n```')).toEqual({ score: 0.8, reason: 'ok' });
  });
});

describe('reporters', () => {
  it('escapes XML and marks failures in JUnit', async () => {
    const xml = toJUnit(await runDataset(ds, { provider: echo }));
    expect(xml).toContain('tests="2" failures="1"');
    expect(xml).toContain('hello &lt;b&gt;');
  });
  it('produces a standalone HTML report', async () => {
    const html = toHtml(await runDataset(ds, { provider: echo }));
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('50.0%');
  });
});

describe('HttpProvider', () => {
  it('templates the body, reads nested answers and context', async () => {
    process.env.TEST_TOKEN = 'abc';
    let sent: { url: string; init: RequestInit } | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(JSON.stringify({ data: { answer: 'Hi', sources: ['doc'] } }));
    }) as typeof fetch;
    const p = new HttpProvider(
      { type: 'http', url: 'https://x.test/chat', headers: { Authorization: 'Bearer ${TEST_TOKEN}' }, bodyTemplate: '{"q": {{input}}}', responsePath: 'data.answer', contextPath: 'data.sources' },
      fakeFetch,
    );
    const r = await p.call('say "hi"');
    expect(r.output).toBe('Hi');
    expect(r.context).toContain('doc');
    expect(JSON.parse(sent!.init.body as string)).toEqual({ q: 'say "hi"' });
    expect((sent!.init.headers as Record<string, string>).Authorization).toBe('Bearer abc');
  });
});
