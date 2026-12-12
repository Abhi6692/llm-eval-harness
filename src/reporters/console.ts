import type { CaseResult, Report } from '../types.js';

const c = {
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
};

export function printCase(r: CaseResult): void {
  const mark = r.pass ? c.green('✔') : c.red('✘');
  console.log(`${mark} ${r.id} ${c.dim(`[${r.category}]`)}`);
  if (r.pass) return;
  for (const run of r.runs) {
    if (run.error) console.log(c.red(`    run ${run.attempt}: error: ${run.error}`));
    for (const a of run.assertions.filter((x) => !x.pass)) console.log(c.red(`    run ${run.attempt}: ${a.type}: ${a.message}`));
  }
  for (const a of r.aggregate.filter((x) => !x.pass)) console.log(c.red(`    ${a.type}: ${a.message}`));
  const sample = r.runs.find((x) => x.output)?.output ?? '';
  if (sample) console.log(c.dim(`    answer: ${sample.slice(0, 160)}${sample.length > 160 ? '…' : ''}`));
}

export function printSummary(report: Report, threshold: number): void {
  console.log('');
  console.log(c.bold(`${report.dataset}  ·  ${report.provider}`));
  for (const [cat, v] of Object.entries(report.byCategory)) {
    const pct = Math.round((v.passed / v.total) * 100);
    console.log(`  ${cat.padEnd(18)} ${String(v.passed).padStart(3)}/${v.total}  ${pct}%`);
  }
  const pct = (report.passRate * 100).toFixed(1);
  const ok = report.passRate >= threshold;
  console.log('');
  console.log(
    `${ok ? c.green('PASS') : c.red('FAIL')}  ${report.passed}/${report.total} cases passed (${pct}%), threshold ${(threshold * 100).toFixed(0)}%  ·  ${(report.durationMs / 1000).toFixed(1)}s`,
  );
}
