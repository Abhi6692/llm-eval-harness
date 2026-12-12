#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Command } from 'commander';
import { loadConfig, loadDataset } from './config.js';
import { createProvider } from './providers/index.js';
import { AnthropicJudge } from './assertions/judge.js';
import { runDataset } from './runner.js';
import { printCase, printSummary } from './reporters/console.js';
import { toHtml } from './reporters/html.js';
import { toJUnit } from './reporters/junit.js';
import type { ProviderConfig } from './types.js';

const program = new Command()
  .name('llm-eval')
  .description('Test LLM and RAG apps like software: golden datasets, hallucination, grounding and prompt-injection checks.');

program
  .command('run')
  .description('Run an evaluation suite')
  .option('-c, --config <path>', 'config file', 'evals.config.yaml')
  .option('-p, --provider <type>', 'override provider type (anthropic | http | mock)')
  .option('--judge', 'enable LLM-as-judge assertions (needs ANTHROPIC_API_KEY)')
  .option('-r, --repeats <n>', 'runs per case (for consistency checks)')
  .option('-t, --threshold <0..1>', 'minimum pass rate for exit code 0')
  .option('-o, --out <dir>', 'output directory for reports')
  .action(async (opts) => {
    const { config, baseDir } = loadConfig(opts.config);
    const providerCfg = (opts.provider ? { ...config.provider, type: opts.provider } : config.provider) as ProviderConfig;
    const provider = createProvider(providerCfg, baseDir);
    const dataset = loadDataset(resolve(baseDir, config.dataset));
    const judge = opts.judge ? new AnthropicJudge(config.judge?.model) : undefined;
    const threshold = Number(opts.threshold ?? config.threshold ?? 1);

    console.log(`Running ${dataset.cases.length} cases against ${provider.id}${judge ? ' (with LLM judge)' : ''}\n`);
    const report = await runDataset(dataset, {
      provider,
      judge,
      repeats: Number(opts.repeats ?? config.repeats ?? 1),
      concurrency: config.concurrency ?? 4,
      onCaseDone: printCase,
    });
    printSummary(report, threshold);

    const outDir = resolve(opts.out ?? config.outputDir ?? 'eval-results');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    writeFileSync(join(outDir, 'report.html'), toHtml(report));
    writeFileSync(join(outDir, 'junit.xml'), toJUnit(report));
    console.log(`\nReports: ${join(outDir, 'report.html')}  ·  junit.xml  ·  report.json`);

    process.exitCode = report.passRate >= threshold ? 0 : 1;
  });

program.parseAsync().catch((err: Error) => {
  console.error(`\x1b[31merror:\x1b[0m ${err.message}`);
  process.exit(2);
});
