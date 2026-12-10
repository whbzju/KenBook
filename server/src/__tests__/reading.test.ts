import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { JsonStore } from '../store/json-store.js';
import { parseFile } from '../ingest/subtitle-parser.js';
import { LIBRARY_BOOKS } from '../../../shared/library.js';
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

  it('publishes source, book and shelf together across failed replacements and restarts', async () => {
    const store = new JsonStore(dir);
    const original = { ...LIBRARY_BOOKS[0], id: 'publication-test' };
    const raw = parseFile({ filename: 'source.txt', content: 'First edition.' });
    const next = { ...original, title: 'Second edition' };
    const nextRaw = { ...raw, title: next.title };
    const broken = { ...next, toJSON() { throw new Error('failed to serialize book'); } };
    await expect(store.publishBook(broken, nextRaw, 'create')).rejects.toThrow('serialize');
    expect(await library()).toHaveLength(3);
    await store.publishBook(original, raw, 'create');

    for (const [book, source] of [[original, raw], [next, nextRaw]] as const) {
      await expect(store.publishBook(broken, { ...raw, title: 'unpublished' }, 'replace')).rejects.toThrow('serialize');
      const reopened = new JsonStore(dir);
      await reopened.init();
      expect(await reopened.book(book.id)).toEqual(book);
      expect(await reopened.rawSource(book.id)).toEqual(source);
      expect((await library()).find(item => item.id === book.id)?.title).toBe(book.title);
      if (book === original) await reopened.publishBook(next, nextRaw, 'replace');
    }
    await store.deleteBook(original.id);
    await expect(store.publishBook(next, nextRaw, 'replace')).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await library()).toHaveLength(3);
  });

  it('serves the shelf from its index and keeps chapters out of vault responses', async () => {
    const before = await library();
    const vault = (await app.inject('/api/library/vault')).json();
    expect(vault).toHaveLength(before.length);
    expect(Object.keys(vault[0]).sort()).toEqual(['annotations', 'id', 'quotes', 'title']);
    await writeFile(join(dir, 'library', before[0].id, 'book.json'), 'incomplete detail');
    expect(await library()).toEqual(before);
    expect((await app.inject('/api/books/' + before[1].id)).statusCode).toBe(200);
  });

  it.each(['{', '{"metrics":{}}'])('rebuilds a corrupt shelf index (%s) from its book', async invalid => {
    const before = await library();
    const path = join(dir, 'library', before[0].id, 'summary.json');
    await writeFile(path, invalid);
    const response = await app.inject('/api/library');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(before);
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ id: before[0].id, metrics: before[0].metrics });
    // If the source is also unreadable the other books must still be listed.
    await writeFile(path, invalid);
    await writeFile(join(dir, 'library', before[0].id, 'book.json'), '{');
    expect(await library()).toEqual(before.slice(1));
  });

  it('returns healthy vault entries and identifies an unreadable book', async () => {
    const books = await library();
    const path = join(dir, 'library', books[0].id, 'book.json');
    await writeFile(path, '{');
    const response = await app.inject('/api/library/vault?includeUnavailable=true');
    expect(response.statusCode).toBe(200);
    const vault = response.json();
    expect(vault.unavailableIds).toEqual([books[0].id]);
    expect(vault.books.map((book: BookSummary) => book.id).sort()).toEqual(books.slice(1).map(book => book.id).sort());
    expect(vault.books.some((book: { quotes: unknown[] }) => book.quotes.length)).toBe(true);
    expect((await app.inject('/api/library/vault')).json()).toEqual(vault.books);
  });

  it('records a visit without overwriting a newer saved position', async () => {
    await patch('progress', { bookId: 'b', progress: 90, lastBlockId: 'later' });
    const readAt = new Date().toISOString();
    expect((await patch('progress', { bookId: 'b', readAt })).statusCode).toBe(200);
    expect((await user()).state).toMatchObject({
      progressByBook: { b: 90 }, lastBlockByBook: { b: 'later' }, lastReadAtByBook: { b: readAt }
    });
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
