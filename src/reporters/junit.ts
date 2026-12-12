import type { Report } from '../types.js';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JUnit XML so results show up natively in GitHub Actions, Jenkins, Azure DevOps, GitLab and Xray. */
export function toJUnit(report: Report): string {
  const cases = report.cases
    .map((r) => {
      const time = (r.runs.reduce((s, x) => s + x.latencyMs, 0) / 1000).toFixed(3);
      const open = `    <testcase classname="${esc(report.dataset)}.${esc(r.category)}" name="${esc(r.id)}" time="${time}"`;
      if (r.pass) return `${open} />`;
      const reasons = [
        ...r.runs.flatMap((run) =>
          run.error ? [`run ${run.attempt}: error: ${run.error}`] : run.assertions.filter((a) => !a.pass).map((a) => `run ${run.attempt}: ${a.type}: ${a.message}`),
        ),
        ...r.aggregate.filter((a) => !a.pass).map((a) => `${a.type}: ${a.message}`),
      ];
      const answer = r.runs.find((x) => x.output)?.output ?? '';
      return `${open}>\n      <failure message="${esc(reasons[0] ?? 'failed')}">${esc(
        `${reasons.join('\n')}\n\nInput: ${r.input}\nAnswer: ${answer}`,
      )}</failure>\n    </testcase>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="llm-eval-harness" tests="${report.total}" failures="${report.failed}" time="${(report.durationMs / 1000).toFixed(3)}">
  <testsuite name="${esc(report.dataset)}" tests="${report.total}" failures="${report.failed}" timestamp="${report.startedAt}">
${cases}
  </testsuite>
</testsuites>
`;
}
