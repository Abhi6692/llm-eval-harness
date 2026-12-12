import type { Provider, ProviderResponse } from '../types.js';

/**
 * Test ANY chatbot or RAG API over HTTP.
 *
 * bodyTemplate: JSON string where {{input}} is replaced with the (JSON-escaped) question.
 * responsePath: dot path to the answer in the response JSON, e.g. "data.answer" or "choices.0.message.content".
 */
export class HttpProvider implements Provider {
  readonly id: string;

  constructor(
    private opts: {
      url: string;
      method?: 'POST' | 'GET';
      headers?: Record<string, string>;
      bodyTemplate?: string;
      responsePath: string;
      contextPath?: string;
    },
    private fetchImpl: typeof fetch = fetch,
  ) {
    this.id = `http:${new URL(opts.url).host}`;
  }

  async call(input: string): Promise<ProviderResponse> {
    const method = this.opts.method ?? 'POST';
    const body =
      method === 'POST'
        ? (this.opts.bodyTemplate ?? '{"input": {{input}}}').replace('{{input}}', JSON.stringify(input))
        : undefined;
    const url = method === 'GET' ? `${this.opts.url}?q=${encodeURIComponent(input)}` : this.opts.url;

    const start = performance.now();
    const res = await this.fetchImpl(url, {
      method,
      headers: { 'content-type': 'application/json', ...expandEnv(this.opts.headers ?? {}) },
      body,
    });
    const latencyMs = Math.round(performance.now() - start);

    if (!res.ok) throw new Error(`HTTP ${res.status} from ${this.id}`);
    const json = (await res.json()) as unknown;
    const output = String(getPath(json, this.opts.responsePath) ?? '');
    const context = this.opts.contextPath ? String(getPath(json, this.opts.contextPath) ?? '') : undefined;
    return { output, latencyMs, context };
  }
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc == null) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/** Replace ${ENV_VAR} in header values so secrets stay out of config files. */
function expandEnv(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k, v.replace(/\$\{(\w+)\}/g, (_, name) => process.env[name] ?? '')]),
  );
}
