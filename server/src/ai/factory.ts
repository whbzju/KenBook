import { z } from 'zod';
import type { AIHostConfig } from '../../../shared/types.js';
import { CliHost } from './cli-host.js';
import { ApiHost } from './api-host.js';

export const hostSchema = z
  .strictObject({
    kind: z.enum([
      'openai-api',
      'anthropic-api',
      'gemini-api',
      'codex-cli',
      'antigravity-cli',
      'claude-cli',
      'custom-cli'
    ]),
    apiKeyEnv: z
      .string()
      .regex(/^[A-Z_][A-Z_0-9]*$/)
      .optional(),
    baseUrl: z
      .url()
      .refine((v) => {
        const u = new URL(v);
        return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash;
      })
      .optional(),
    model: z.string().trim().min(1).max(160).optional(),
    cliBinary: z.string().trim().min(1).max(1024).optional(),
    cliArgsTemplate: z.array(z.string().max(4000)).max(100).optional(),
    timeoutMs: z.number().int().min(1000).max(1800000).optional()
  })
  .refine((c) => c.kind !== 'custom-cli' || !!c.cliBinary, '请填写自定义 CLI 可执行文件');
export function createHost(config: AIHostConfig) {
  return config.kind.endsWith('-api') ? new ApiHost(config) : new CliHost(config);
}
