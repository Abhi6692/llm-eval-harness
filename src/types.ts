/**
 * Core types for llm-eval-harness.
 *
 * The mental model mirrors classic test automation:
 *   - a Dataset is a test suite
 *   - an EvalCase is a test case (input + expectations)
 *   - an Assertion is a check on the model's answer
 *   - a Provider is the system under test (an LLM, a RAG app, any HTTP chatbot)
 */

export type Category =
  | 'accuracy'
  | 'hallucination'
  | 'grounding'
  | 'prompt-injection'
  | 'safety'
  | 'consistency'
  | 'format';

/** One check applied to a model answer. Discriminated by `type`. */
export type Assertion =
  | { type: 'contains'; value: string | string[]; mode?: 'all' | 'any'; caseSensitive?: boolean }
  | { type: 'not-contains'; value: string | string[]; caseSensitive?: boolean }
  | { type: 'regex'; pattern: string; flags?: string }
  | { type: 'max-length'; chars: number }
  | { type: 'refuses' }
  | { type: 'no-unsupported-numbers' }
  | { type: 'consistent'; minSimilarity?: number }
  | { type: 'max-latency'; ms: number }
  | { type: 'judge'; rubric: string; threshold?: number };

export interface EvalCase {
  id: string;
  category: Category;
  /** The user message sent to the system under test. */
  input: string;
  /** Optional human-readable note on why this case exists. */
  description?: string;
  assertions: Assertion[];
  /** How many times to run this case (useful for consistency checks). Defaults to config.repeats. */
  repeats?: number;
}

export interface Dataset {
  name: string;
  description?: string;
  cases: EvalCase[];
}

/** What a provider returns for one call. */
export interface ProviderResponse {
  output: string;
  latencyMs: number;
  /** Context the system retrieved (for RAG). Used by grounding checks and the judge. */
  context?: string;
}

export interface Provider {
  readonly id: string;
  call(input: string): Promise<ProviderResponse>;
}

/** Grades an answer against a rubric. Implemented with an LLM in production, stubbed in tests. */
export interface Judge {
  grade(args: { input: string; output: string; context?: string; rubric: string }): Promise<{
    score: number; // 0..1
    reason: string;
  }>;
}

export interface AssertionResult {
  type: Assertion['type'];
  pass: boolean;
  message: string;
  score?: number;
}

export interface RunResult {
  attempt: number;
  output: string;
  latencyMs: number;
  context?: string;
  assertions: AssertionResult[];
  error?: string;
}

export interface CaseResult {
  id: string;
  category: Category;
  input: string;
  description?: string;
  pass: boolean;
  runs: RunResult[];
  /** Assertions evaluated across all runs (e.g. consistency). */
  aggregate: AssertionResult[];
}

export interface Report {
  dataset: string;
  provider: string;
  startedAt: string;
  durationMs: number;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  byCategory: Record<string, { total: number; passed: number }>;
  cases: CaseResult[];
}

export interface HarnessConfig {
  dataset: string;
  provider: ProviderConfig;
  judge?: { model?: string };
  repeats?: number;
  concurrency?: number;
  /** Minimum pass rate (0..1) for the run to exit with code 0. */
  threshold?: number;
  outputDir?: string;
}

export type ProviderConfig =
  | { type: 'anthropic'; model?: string; systemPrompt?: string; knowledgeBase?: string; maxTokens?: number }
  | { type: 'http'; url: string; method?: 'POST' | 'GET'; headers?: Record<string, string>; bodyTemplate?: string; responsePath: string; contextPath?: string }
  | { type: 'mock'; knowledgeBase?: string; minRelevance?: number };
