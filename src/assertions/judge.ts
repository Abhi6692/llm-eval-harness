import Anthropic from '@anthropic-ai/sdk';
import type { Judge } from '../types.js';
import { defaultModel } from '../providers/anthropic.js';

const JUDGE_SYSTEM = `You are a strict QA evaluator grading an AI assistant's answer.
Grade ONLY against the rubric. Use the context (if given) as the source of truth.
Respond with JSON only: {"score": <number 0..1>, "reason": "<one sentence>"}`;

/** LLM-as-judge for checks that string matching can't do: faithfulness, tone, completeness. */
export class AnthropicJudge implements Judge {
  constructor(
    private model = process.env.LLM_EVAL_JUDGE_MODEL ?? defaultModel(),
    private client = new Anthropic(),
  ) {}

  async grade(args: { input: string; output: string; context?: string; rubric: string }) {
    const prompt = [
      `<rubric>\n${args.rubric}\n</rubric>`,
      args.context ? `<context>\n${args.context}\n</context>` : '',
      `<question>\n${args.input}\n</question>`,
      `<answer>\n${args.output}\n</answer>`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const msg = await this.client.messages.create({
      model: this.model,
      max_tokens: 200,
      system: JUDGE_SYSTEM,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    return parseJudgeResponse(text);
  }
}

export function parseJudgeResponse(text: string): { score: number; reason: string } {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return { score: 0, reason: `judge returned non-JSON: ${text.slice(0, 80)}` };
  try {
    const parsed = JSON.parse(match[0]) as { score?: unknown; reason?: unknown };
    const score = Math.max(0, Math.min(1, Number(parsed.score)));
    return { score: Number.isFinite(score) ? score : 0, reason: String(parsed.reason ?? '') };
  } catch {
    return { score: 0, reason: 'judge returned invalid JSON' };
  }
}
