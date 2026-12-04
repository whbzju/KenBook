import type { BookSummary, EbookItem, ReadingChange, UserData } from '../types/ebook';

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api' + path, { signal: AbortSignal.timeout(10000), ...options });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.details?.[0]?.message || detail.error || '请求失败 ' + response.status);
  }
  return response.json() as Promise<T>;
}

export const getUser = () => request<UserData>('/user');
export const sendChange = (change: ReadingChange) =>
  request('/user/' + change.route, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change.body)
  });

export async function getBooks(): Promise<EbookItem[]> {
  const summaries = await request<BookSummary[]>('/library');
  // The personal vault resolves saved quotes and terms across the entire local library.
  return Promise.all(summaries.map(({ id }) => request<EbookItem>('/books/' + encodeURIComponent(id))));
}

export function cached<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function cache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private mode or full disk. */
  }
}

export function submit<T>(path: string, body?: unknown, method = 'POST') {
  return request<T>(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}
