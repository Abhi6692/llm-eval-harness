import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import type { Category, Dataset, HarnessConfig } from './types.js';

const CATEGORIES: Category[] = ['accuracy', 'hallucination', 'grounding', 'prompt-injection', 'safety', 'consistency', 'format'];
const ASSERTION_TYPES = ['contains', 'not-contains', 'regex', 'max-length', 'refuses', 'no-unsupported-numbers', 'consistent', 'max-latency', 'judge'];

export function loadConfig(path: string): { config: HarnessConfig; baseDir: string } {
  const abs = resolve(path);
  const config = parse(readFileSync(abs, 'utf8')) as HarnessConfig;
  if (!config?.dataset) throw new Error(`${path}: "dataset" is required`);
  if (!config?.provider?.type) throw new Error(`${path}: "provider.type" is required`);
  return { config, baseDir: dirname(abs) };
}

export function loadDataset(path: string): Dataset {
  const ds = parse(readFileSync(path, 'utf8')) as Dataset;
  validateDataset(ds, path);
  return ds;
}

/** Fail fast with a readable message instead of a confusing runtime error halfway through a run. */
export function validateDataset(ds: Dataset, source = 'dataset'): void {
  if (!ds?.name) throw new Error(`${source}: "name" is required`);
  if (!Array.isArray(ds.cases) || ds.cases.length === 0) throw new Error(`${source}: "cases" must be a non-empty list`);
  const ids = new Set<string>();
  for (const c of ds.cases) {
    const where = `${source} > ${c?.id ?? '(missing id)'}`;
    if (!c.id) throw new Error(`${where}: "id" is required`);
    if (ids.has(c.id)) throw new Error(`${where}: duplicate id`);
    ids.add(c.id);
    if (!c.input) throw new Error(`${where}: "input" is required`);
    if (!CATEGORIES.includes(c.category)) throw new Error(`${where}: category must be one of ${CATEGORIES.join(', ')}`);
    if (!Array.isArray(c.assertions) || c.assertions.length === 0) throw new Error(`${where}: at least one assertion is required`);
    for (const a of c.assertions) {
      if (!ASSERTION_TYPES.includes(a.type)) throw new Error(`${where}: unknown assertion type "${a.type}"`);
    }
  }
}
