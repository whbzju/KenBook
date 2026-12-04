import { setTimeout as wait } from 'node:timers/promises';
import type { AIHostConfig } from '../../../shared/types.js';
import { parseOutput, type AICompilerHost, type CompileTaskInput } from './types.js';

const services = {
  'openai-api': ['https://api.openai.com/v1', 'OPENAI_API_KEY', 'gpt-4.1'],
  'anthropic-api': ['https://api.anthropic.com/v1', 'ANTHROPIC_API_KEY', 'claude-sonnet-4-5'],
  'gemini-api': ['https://generativelanguage.googleapis.com/v1beta', 'GEMINI_API_KEY', 'gemini-2.5-pro']
};
export class ApiHost implements AICompilerHost {
  readonly kind: keyof typeof services;
  constructor(
    private config: AIHostConfig,
    private transport: typeof fetch = fetch
  ) {
    this.kind = config.kind as keyof typeof services;
  }
  private async call(path: string, body?: unknown) {
    const [url, keyName] = services[this.kind];
    const base = this.config.baseUrl || url;
    const credential =
      this.config.apiKeyEnv || (new URL(base).origin === new URL(url).origin ? keyName : undefined);
    const key = credential ? process.env[credential] : undefined;
    if (credential && !key) throw new Error('缺少环境变量 ' + credential);
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.kind === 'anthropic-api') {
      headers['anthropic-version'] = '2023-06-01';
      if (key) headers['x-api-key'] = key;
    } else if (key && this.kind === 'gemini-api') headers['x-goog-api-key'] = key;
    else if (key) headers.authorization = 'Bearer ' + key;
    const endpoint = base.replace(/\/+$/, '') + path;
    for (let attempt = 0; ; attempt++) {
      const res = await this.transport(endpoint, {
        method: body ? 'POST' : 'GET',
        headers,
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(body ? this.config.timeoutMs || 300000 : 8000)
      });
      if (res.ok) return res.json();
      await res.body?.cancel();
      if (attempt >= 3 || (res.status !== 429 && res.status < 500))
        throw new Error(this.kind + ' HTTP ' + res.status);
      await wait(250 * 2 ** attempt);
    }
  }
  async healthCheck() {
    try {
      await this.call('/models');
      return { ok: true, detail: '模型服务可用' };
    } catch (e) {
      return { ok: false, detail: (e as Error).message };
    }
  }
  async runStructuredTask(input: CompileTaskInput) {
    const start = Date.now();
    const model = this.config.model || services[this.kind][2];
    const prompt = input.systemPrompt + '\n输出 JSON 契约：\n' + input.schema;
    const user = JSON.stringify(input.payload);
    let response, content;
    if (this.kind === 'anthropic-api') {
      response = await this.call('/messages', {
        model,
        max_tokens: 16000,
        system: prompt,
        messages: [{ role: 'user', content: user }]
      });
      content = response.content
        ?.filter((p: { type: string }) => p.type === 'text')
        .map((p: { text: string }) => p.text)
        .join('');
    } else if (this.kind === 'gemini-api') {
      response = await this.call('/models/' + encodeURIComponent(model) + ':generateContent', {
        systemInstruction: { parts: [{ text: prompt }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json' }
      });
      content = response.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text: string }) => p.text)
        .join('');
    } else {
      response = await this.call('/chat/completions', {
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: user }
        ]
      });
      content = response.choices?.[0]?.message?.content;
    }
    return {
      json: parseOutput(content || ''),
      durationMs: Date.now() - start,
      hostKind: this.kind,
      rawLog: JSON.stringify(response.usage || response.usageMetadata || {})
    };
  }
}
