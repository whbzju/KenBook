import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import type { BookSummary } from '../../../shared/types.js';

describe('local library and reading state', () => {
  let dir: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ken-test-'));
    app = await createApp(dir);
  });
  afterEach(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  const library = async () => (await app.inject('/api/library')).json<BookSummary[]>();
  const user = async () => (await app.inject('/api/user')).json();
  const patch = (route: string, payload: object) =>
    app.inject({ method: 'PATCH', url: '/api/user/' + route, payload });

  it('seeds three books once and keeps deletions after restart', async () => {
    const books = await library();
    expect(books).toHaveLength(3);
    for (const book of books) {
      const url = '/api/books/' + book.id;
      expect((await app.inject(url)).json().chapters.length).toBeGreaterThan(0);
      expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(200);
      expect((await app.inject(url)).statusCode).toBe(404);
    }
    await app.close();
    app = await createApp(dir);
    expect(await library()).toEqual([]);
  });

  it('persists mastery and reflects it in both interviews after restart', async () => {
    const prior = await library();
    const payload = { conceptKey: 'sharpe-ratio', mastered: true };
    await Promise.all([patch('mastered', payload), patch('mastered', payload)]);
    expect(JSON.parse(await readFile(join(dir, 'user/profile.json'), 'utf8')).masteredKeys).toEqual([
      'sharpe-ratio'
    ]);
    await app.close();
    app = await createApp(dir);
    const after = await library();
    expect(after.map((b, i) => prior[i].remainingTerms - b.remainingTerms)).toEqual([1, 1, 0]);
    expect((await user()).profile.masteredKeys).toEqual(['sharpe-ratio']);
    await patch('mastered', { ...payload, mastered: false });
    expect(await library()).toEqual(prior);
  });

  it('preserves concurrent updates, including partial nested preferences', async () => {
    const changes = Array.from({ length: 20 }, (_, i) =>
      patch('starred', { starKey: 'book::q::' + i, starred: true })
    );
    const responses = await Promise.all([
      ...changes,
      patch('prefs', { theme: 'night' }),
      patch('prefs', { layers: { term: false } }),
      patch('progress', { bookId: 'sample', progress: 65, lastBlockId: 't-1' }),
      patch('mastered', { conceptKey: 'drawdown', mastered: true }),
      app.inject({ method: 'PUT', url: '/api/user/profile', payload: { learningDomains: ['music'] } })
    ]);
    expect(responses.every((r) => r.statusCode === 200)).toBe(true);
    await patch('progress', { bookId: 'sample', progress: 67 });
    const { profile, state } = await user();
    expect(state.starredItems).toHaveLength(20);
    expect(state.prefs).toMatchObject({ theme: 'night', layers: { term: false, note: true } });
    expect(state).toMatchObject({ progressByBook: { sample: 67 }, lastBlockByBook: { sample: 't-1' } });
    expect(profile).toMatchObject({ learningDomains: ['music'], masteredKeys: ['drawdown'] });
  });

  it('rejects invalid IDs and payloads without changing local data', async () => {
    const before = await user();
    expect((await patch('prefs', { layers: { term: 'false' } })).statusCode).toBe(400);
    expect((await patch('progress', { bookId: '../profile', progress: 101 })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/books/%2e%2e%2fuser' })).statusCode).toBe(400);
    expect(await user()).toEqual(before);
  });
});

it('restricts browser writes to the local origin and rejects plaintext credential fields', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ken-origin-'));
  const app = await createApp(dir);
  try {
    const route = { method: 'PUT' as const, url: '/api/settings/ai', payload: { kind: 'codex-cli' } };
    expect(
      (await app.inject({ ...route, headers: { host: 'localhost:5173', origin: 'http://localhost:5173' } }))
        .statusCode
    ).toBe(200);
    expect(
      (await app.inject({ ...route, headers: { host: 'localhost:5173', origin: 'https://example.com' } }))
        .statusCode
    ).toBe(403);
    expect((await app.inject({ ...route, headers: { host: 'example.com' } })).statusCode).toBe(403);
    expect((await app.inject({ ...route, payload: { kind: 'openai-api', apiKey: 'fake' } })).statusCode).toBe(
      400
    );
    expect((await app.inject('/api/settings/ai')).json()).toEqual({ kind: 'codex-cli' });
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
