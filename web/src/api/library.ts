import { bookSummary, shelfEntry } from '../../../shared/reading';
import type { BookSummary, EbookItem, VaultBook, VaultResult } from '../types/ebook';
import { cache, cached, request } from './client';

const shelfKey = 'ken.shelf.v2';
const vaultKey = 'ken.vault.v2';
const bookKey = (id: string) => 'ken.book.v2.' + id;

const legacyKey = 'ken.library.v1';
const legacyBooks = () => cached<EbookItem[]>(legacyKey, []);

export function cachedShelf(): BookSummary[] {
  const shelf = cached<BookSummary[] | null>(shelfKey, null);
  const legacy = legacyBooks();
  const initial = shelf ?? legacy.map(book => bookSummary(shelfEntry(book), new Set()));
  if (legacy.length) {
    try {
      // Keep the full list discoverable even if only a prefix of the bodies fits.
      localStorage.setItem(shelfKey, JSON.stringify(initial));
      const pending = legacy.filter(book => localStorage.getItem(bookKey(book.id)) === null);
      if (pending.length !== legacy.length) {
        if (pending.length) localStorage.setItem(legacyKey, JSON.stringify(pending));
        else localStorage.removeItem(legacyKey);
      }
      let index = 0;
      while (index < pending.length) {
        const start = index;
        try {
          for (; index < pending.length; index++) {
            const book = pending[index];
            localStorage.setItem(bookKey(book.id), JSON.stringify(book));
          }
        } catch (error) {
          if (index === start) throw error; // The next body still lives in the legacy array.
        }
        // Shrink only after durable copies exist, then retry with the released space.
        if (index === pending.length) localStorage.removeItem(legacyKey);
        else localStorage.setItem(legacyKey, JSON.stringify(pending.slice(index)));
      }
    } catch { /* Private mode or insufficient space for even one more body. */ }
  }
  return initial;
}

export const cachedBook = (id: string) => cached<EbookItem | null>(bookKey(id), null)
  ?? legacyBooks().find(book => book.id === id);

export function cachedVault(shelf: BookSummary[]): VaultBook[] {
  const saved = new Map((cached<VaultBook[] | null>(vaultKey, null) ?? legacyBooks()).map(book => [book.id, book]));
  return shelf.flatMap(({ id }) => {
    const book = saved.get(id) ?? cached<EbookItem | null>(bookKey(id), null);
    return book ? [{ id, title: book.title, annotations: book.annotations, quotes: book.quotes }] : [];
  });
}

export const getShelf = () => request<BookSummary[]>('/library');
export function saveShelf(books: BookSummary[]) {
  cache(shelfKey, books);
  const ids = new Set(books.map(book => book.id));
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(bookKey('')) && !ids.has(key.slice(bookKey('').length))) localStorage.removeItem(key);
    }
    const legacy = legacyBooks();
    if (legacy.some(book => !ids.has(book.id))) {
      localStorage.setItem(legacyKey, JSON.stringify(legacy.filter(book => ids.has(book.id))));
    }
  } catch { /* Private browsing may disable local storage. */ }
}
export const getBook = (id: string) => request<EbookItem>('/books/' + encodeURIComponent(id));
export const saveBook = (book: EbookItem) => cache(bookKey(book.id), book);
export const getVault = () => request<VaultResult>('/library/vault?includeUnavailable=true');
export const saveVault = (books: VaultBook[]) => cache(vaultKey, books);
