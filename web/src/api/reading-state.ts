import { defaultState, patchPrefs, setMembership } from '../../../shared/reading';
import type { ReadingChange, UserReadingStore } from '../types/ebook';
import { cache, cached, getUser, sendChange } from './client';

const legacyKey = 'ken_reader_store_v1';
const cacheKey = 'ken.reader.v2';
const prefix = 'ken.pending.';
const empty: UserReadingStore = { ...defaultState, masteredKeys: [] };
const legacy = cached<Partial<UserReadingStore> | null>(legacyKey, null);
let state = cached<UserReadingStore>(cacheKey, empty);
const listeners = new Set<() => void>();
const volatile = new Map<string, ReadingChange>();
let sequence = 0;

function apply(prev: UserReadingStore, change: ReadingChange): UserReadingStore {
  switch (change.route) {
    case 'mastered':
      return {
        ...prev,
        masteredKeys: setMembership(prev.masteredKeys, change.body.conceptKey, change.body.mastered)
      };
    case 'starred':
      return {
        ...prev,
        starredItems: setMembership(prev.starredItems, change.body.starKey, change.body.starred)
      };
    case 'prefs':
      return { ...prev, prefs: patchPrefs(prev.prefs, change.body) };
    case 'progress': {
      const { bookId, progress, lastBlockId, readAt } = change.body;
      return {
        ...prev,
        progressByBook: progress === undefined ? prev.progressByBook : { ...prev.progressByBook, [bookId]: progress },
        lastReadAtByBook: readAt ? { ...prev.lastReadAtByBook, [bookId]: readAt } : prev.lastReadAtByBook,
        lastBlockByBook: lastBlockId
          ? { ...prev.lastBlockByBook, [bookId]: lastBlockId }
          : prev.lastBlockByBook
      };
    }
  }
}

function remember(change: ReadingChange) {
  const key = prefix + Date.now() + '.' + String(sequence++).padStart(10, '0') + '.' + crypto.randomUUID();
  try {
    localStorage.setItem(key, JSON.stringify(change));
  } catch {
    volatile.set(key, change);
  }
}

function pending() {
  const entries = new Map(volatile);
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const value = cached<ReadingChange | null>(key, null);
      if (value) entries.set(key, value);
    }
  } catch {
    /* Memory queue remains usable. */
  }
  return [...entries].sort(([a], [b]) => a.localeCompare(b));
}

function publish(next: UserReadingStore) {
  state = next;
  cache(cacheKey, state);
  listeners.forEach((fn) => fn());
}

// Upgrade edits from the original browser-only prototype once.
if (legacy && !cached(cacheKey, null)) {
  state = { ...empty, ...legacy, prefs: patchPrefs(empty.prefs, legacy.prefs || {}) };
  for (const conceptKey of state.masteredKeys)
    remember({ route: 'mastered', body: { conceptKey, mastered: true } });
  for (const starKey of state.starredItems) remember({ route: 'starred', body: { starKey, starred: true } });
  for (const [bookId, progress] of Object.entries(state.progressByBook)) {
    if (progress || state.lastBlockByBook[bookId])
      remember({ route: 'progress', body: { bookId, progress, lastBlockId: state.lastBlockByBook[bookId] } });
  }
  if (legacy.prefs) remember({ route: 'prefs', body: legacy.prefs });
  cache(cacheKey, state);
}

async function exchange() {
  for (const [key, change] of pending()) {
    await sendChange(change);
    volatile.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      /* Memory-only operation. */
    }
  }
  const { profile, state: remote } = await getUser();
  // New interactions may have arrived while the request was in flight.
  publish(
    pending().reduce((next, [, change]) => apply(next, change), {
      ...remote,
      masteredKeys: profile.masteredKeys
    })
  );
}

let syncing = false;
let requested = false;
export async function syncReading() {
  requested = true;
  if (syncing) return;
  syncing = true;
  try {
    while (requested) {
      requested = false;
      if (navigator.locks) await navigator.locks.request('ken-reader-sync', exchange);
      else await exchange();
    }
  } catch {
    // Keep the optimistic snapshot and journal for the next connection.
  } finally {
    syncing = false;
  }
}

export function changeReading(change: ReadingChange) {
  remember(change);
  publish(apply(state, change));
  void syncReading();
}

export const readingSnapshot = () => state;
export function subscribeReading(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function watchReading() {
  const onStorage = (event: StorageEvent) => {
    if (event.key === cacheKey) {
      state = pending().reduce((next, [, change]) => apply(next, change), cached(cacheKey, state));
      listeners.forEach((fn) => fn());
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('online', syncReading);
  window.addEventListener('focus', syncReading);
  const timer = window.setInterval(() => {
    if (pending().length) void syncReading();
  }, 10000);
  void syncReading();
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('online', syncReading);
    window.removeEventListener('focus', syncReading);
    window.clearInterval(timer);
  };
}
