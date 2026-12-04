import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CliHost } from '../ai/cli-host.js';
import { ApiHost } from '../ai/api-host.js';
import type { CompileTaskInput } from '../ai/types.js';

const task: CompileTaskInput = {
  taskKind: 'compile-full',
  payload: { message: 'input' },
  schema: 'object',
  systemPrompt: 'Return JSON',
  outputSchemaName: 'EbookItem',
  workDir: ''
};
afterEach(() => vi.unstubAllEnvs());
it('exchanges files through a CLI with literal arguments', async () => {
  const workDir = await mkdtemp(join(tmpdir(), 'ken-cli-'));
  try {
    const host = new CliHost({
      kind: 'custom-cli',
      cliBinary: process.execPath,
      cliArgsTemplate: ['-e', "require('node:fs').copyFileSync(process.env.KEN_INPUT,process.env.KEN_OUTPUT)"]
    });
    expect((await host.healthCheck()).ok).toBe(true);
    expect((await host.runStructuredTask({ ...task, workDir })).json).toEqual(task.payload);
    expect(await readFile(join(workDir, 'schema.md'), 'utf8')).toBe('object');
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
});
it.each(['openai-api', 'anthropic-api', 'gemini-api'] as const)(
  'retries and parses %s structured output',
  async (kind) => {
    vi.stubEnv('KEN_TEST_KEY', 'fixture');
    const json = '{"ok":true}';
    const body = {
      choices: [{ message: { content: json } }],
      content: [{ type: 'text', text: json }],
      candidates: [{ content: { parts: [{ text: json }] } }]
    };
    const transport = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(Response.json(body));
    const result = await new ApiHost({ kind, apiKeyEnv: 'KEN_TEST_KEY' }, transport).runStructuredTask(task);
    expect(result.json).toEqual({ ok: true });
    expect(transport).toHaveBeenCalledTimes(2);
  }
);

it('fails a missing credential without contacting the provider or exposing secrets', async () => {
  vi.stubEnv('KEN_EMPTY_TEST_KEY', '');
  const transport = vi.fn();
  expect(
    (await new ApiHost({ kind: 'openai-api', apiKeyEnv: 'KEN_EMPTY_TEST_KEY' }, transport).healthCheck()).ok
  ).toBe(false);
  expect(transport).not.toHaveBeenCalled();
});

it('does not forward a default provider credential to a custom gateway', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'fixture-only');
  const transport = vi.fn().mockResolvedValue(Response.json({ data: [] }));
  const host = new ApiHost({ kind: 'openai-api', baseUrl: 'http://localhost:11434/v1' }, transport);
  expect((await host.healthCheck()).ok).toBe(true);
  expect(transport.mock.calls[0][1].headers.authorization).toBeUndefined();
});
