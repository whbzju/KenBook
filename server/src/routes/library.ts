import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { JsonStore } from '../store/json-store.js';

export const bookId = z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/);
const params = z.object({ id: bookId });
export function libraryRoutes(app: FastifyInstance, store: JsonStore) {
  app.get('/api/library', () => store.library());
  app.get<{ Querystring: { includeUnavailable?: string } }>('/api/library/vault', async req => {
    const vault = await store.vault();
    return req.query.includeUnavailable === 'true' ? vault : vault.books;
  });
  app.get('/api/books/:id', (req) => store.book(params.parse(req.params).id));
  app.delete('/api/books/:id', async (req) => {
    await store.deleteBook(params.parse(req.params).id);
    return { ok: true };
  });
}
