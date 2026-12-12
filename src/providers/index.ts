import { resolve } from 'node:path';
import type { Provider, ProviderConfig } from '../types.js';
import { AnthropicProvider } from './anthropic.js';
import { HttpProvider } from './http.js';
import { MockRagProvider } from './mock.js';

export function createProvider(cfg: ProviderConfig, baseDir: string): Provider {
  const kb = 'knowledgeBase' in cfg && cfg.knowledgeBase ? resolve(baseDir, cfg.knowledgeBase) : undefined;
  switch (cfg.type) {
    case 'anthropic':
      return new AnthropicProvider({ ...cfg, knowledgeBase: kb });
    case 'http':
      return new HttpProvider(cfg);
    case 'mock':
      return new MockRagProvider({ knowledgeBase: kb, minRelevance: cfg.minRelevance });
    default:
      throw new Error(`Unknown provider type: ${(cfg as { type: string }).type}`);
  }
}

export { AnthropicProvider, HttpProvider, MockRagProvider };
