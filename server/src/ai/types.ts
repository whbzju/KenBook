import type { AIHostConfig } from '../../../shared/types.js';

export interface CompileTaskInput {
  taskKind: 'warmup' | 'outline' | 'compile-full' | 'compile-chunk' | 'enrich' | 'repair';
  systemPrompt: string;
  payload: unknown;
  outputSchemaName: string;
  schema: string;
  workDir: string;
}
export interface CompileTaskResult {
  json: unknown;
  durationMs: number;
  hostKind: AIHostConfig['kind'] | 'mock';
  rawLog?: string;
}
export interface AICompilerHost {
  readonly kind: CompileTaskResult['hostKind'];
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
  runStructuredTask(input: CompileTaskInput): Promise<CompileTaskResult>;
}
export function parseOutput(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const last = [...text.matchAll(/^\s*[\x60]{3}(?:json)?\s*\n([\s\S]*?)\n[\x60]{3}/gim)].at(-1);
    if (last) return JSON.parse(last[1]);
    throw new Error('编译引擎没有返回合法 JSON');
  }
}
