import { useEffect, useSyncExternalStore } from 'react';
import type { AnnType, PrefsPatch } from '../types/ebook';
import { changeReading, readingSnapshot, subscribeReading, watchReading } from '../api/reading-state';

const updatePrefs = (body: PrefsPatch) => changeReading({ route: 'prefs', body });
const toggleLayer = (layer: AnnType) =>
  updatePrefs({
    pureMode: false,
    layers: { [layer]: !readingSnapshot().prefs.layers[layer] }
  });
const toggleMastered = (conceptKey: string) =>
  changeReading({
    route: 'mastered',
    body: { conceptKey, mastered: !readingSnapshot().masteredKeys.includes(conceptKey) }
  });
const toggleStarred = (starKey: string) =>
  changeReading({
    route: 'starred',
    body: { starKey, starred: !readingSnapshot().starredItems.includes(starKey) }
  });
const setBookProgress = (bookId: string, pct: number, lastBlockId?: string) => {
  const progress = Math.max(0, Math.min(100, Math.round(pct)));
  if (
    readingSnapshot().progressByBook[bookId] !== progress ||
    (lastBlockId && readingSnapshot().lastBlockByBook[bookId] !== lastBlockId)
  )
    changeReading({ route: 'progress', body: { bookId, progress, lastBlockId } });
};

export function useReadingStore() {
  const store = useSyncExternalStore(subscribeReading, readingSnapshot);
  useEffect(watchReading, []);
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = store.prefs.theme;
    html.dataset.font = store.prefs.font;
    html.dataset.size = store.prefs.size;
  }, [store.prefs]);
  return { store, updatePrefs, toggleLayer, toggleMastered, toggleStarred, setBookProgress };
}
