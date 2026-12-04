import type { AICompilerHost, CompileTaskInput } from './types.js';

// Injected by tests only. Real imports always use the configured API or CLI.
export class MockHost implements AICompilerHost {
  readonly kind = 'mock' as const;
  constructor(private respond: (input: CompileTaskInput) => unknown) {}
  async healthCheck() {
    return { ok: true, detail: 'test' };
  }
  async runStructuredTask(input: CompileTaskInput) {
    return { hostKind: this.kind, json: await this.respond(input), durationMs: 0 };
  }
}
