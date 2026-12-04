import { useState, useEffect, useCallback } from 'react';
import { UserReadingStore, ReaderPrefs, AnnType } from '../types/ebook';

const STORAGE_KEY = 'ken_reader_store_v1';

const DEFAULT_PREFS: ReaderPrefs = {
  theme: 'paper',
  font: 'serif',
  size: 'md',
  pureMode: false,
  translationMode: 'hidden',
  layers: {
    term: true,
    vocab: true,
    entity: true,
    note: true
  }
};

const DEFAULT_STORE: UserReadingStore = {
  prefs: DEFAULT_PREFS,
  masteredKeys: [],
  starredItems: [],
  progressByBook: {
    'pod-shops-risk-models': 0,
    'capital-allocators-moats': 0,
    'against-the-gods-ch1': 0
  },
  lastBlockByBook: {}
};

function loadStore(): UserReadingStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STORE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STORE),
      ...parsed,
      prefs: {
        ...DEFAULT_PREFS,
        ...(parsed.prefs || {}),
        layers: { ...DEFAULT_PREFS.layers, ...(parsed.prefs?.layers || {}) }
      }
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function useReadingStore() {
  const [store, setStore] = useState<UserReadingStore>(loadStore);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore quota errors
    }
  }, [store]);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = store.prefs.theme;
    html.dataset.font = store.prefs.font;
    html.dataset.size = store.prefs.size;
  }, [store.prefs.theme, store.prefs.font, store.prefs.size]);

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setStore(prev => ({
      ...prev,
      prefs: { ...prev.prefs, ...patch }
    }));
  }, []);

  const toggleLayer = useCallback((layer: AnnType) => {
    setStore(prev => ({
      ...prev,
      prefs: {
        ...prev.prefs,
        pureMode: false,
        layers: {
          ...prev.prefs.layers,
          [layer]: !prev.prefs.layers[layer]
        }
      }
    }));
  }, []);

  const toggleMastered = useCallback((conceptKey: string) => {
    setStore(prev => {
      const exists = prev.masteredKeys.includes(conceptKey);
      return {
        ...prev,
        masteredKeys: exists
          ? prev.masteredKeys.filter(k => k !== conceptKey)
          : [...prev.masteredKeys, conceptKey]
      };
    });
  }, []);

  const toggleStarred = useCallback((starKey: string) => {
    setStore(prev => {
      const exists = prev.starredItems.includes(starKey);
      return {
        ...prev,
        starredItems: exists
          ? prev.starredItems.filter(k => k !== starKey)
          : [...prev.starredItems, starKey]
      };
    });
  }, []);

  const setBookProgress = useCallback((bookId: string, pct: number) => {
    setStore(prev => {
      const rounded = Math.max(0, Math.min(100, Math.round(pct)));
      if (prev.progressByBook[bookId] === rounded) return prev;
      return {
        ...prev,
        progressByBook: {
          ...prev.progressByBook,
          [bookId]: rounded
        }
      };
    });
  }, []);

  return {
    store,
    updatePrefs,
    toggleLayer,
    toggleMastered,
    toggleStarred,
    setBookProgress
  };
}
