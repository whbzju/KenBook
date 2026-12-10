import { changeReading, readingSnapshot } from './api/reading-state';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { cache, cached, getBooks } from './api/client';
import { LIBRARY_BOOKS } from './data/library';
import { useReadingStore } from './hooks/useReadingStore';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';

function readBookIdFromUrl(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('book');
  } catch {
    return null;
  }
}

function writeBookIdToUrl(id: string | null) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('warmup');
    if (id) url.searchParams.set('book', id);
    else url.searchParams.delete('book');
    if (url.toString() !== window.location.href) {
      window.history.pushState({ bookId: id }, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore history errors in restricted environments
  }
}

export const App: React.FC = () => {
  const { store, updatePrefs, toggleLayer, toggleMastered, toggleStarred, setBookProgress } =
    useReadingStore();

  const [books, setBooks] = useState(() => cached('ken.library.v1', LIBRARY_BOOKS));
  const requestId = useRef(0);
  const refreshBooks = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const library = await getBooks();
      if (id === requestId.current) {
        setBooks(library);
        cache('ken.library.v1', library);
      }
    } catch {
      /* Continue reading cached books when offline. */
    }
  }, []);
  useEffect(() => {
    void refreshBooks();
    window.addEventListener('online', refreshBooks);
    return () => {
      requestId.current++;
      window.removeEventListener('online', refreshBooks);
    };
  }, [refreshBooks]);

  const [activeBookId, setActiveBookId] = useState<string | null>(readBookIdFromUrl);
  useEffect(() => {
    const onPop = () => setActiveBookId(readBookIdFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const activeBook = activeBookId ? books.find((b) => b.id === activeBookId) || null : null;

  return (
    <>
      {activeBook ? (
        <ReaderView
          key={activeBook.id}
          onRefresh={refreshBooks}
          book={activeBook}
          store={store}
          onBack={() => { writeBookIdToUrl(null); setActiveBookId(null); }}
          onUpdatePrefs={updatePrefs}
          onToggleLayer={toggleLayer}
          onToggleMastered={toggleMastered}
          onToggleStarred={toggleStarred}
          onSetProgress={setBookProgress}
          onShowToast={showToast}
        />
      ) : (
        <LibraryView
          books={books}
          onRefresh={refreshBooks}
          store={store}
          onOpenBook={(id) => {
            changeReading({
              route: 'progress',
              body: {
                bookId: id,
                progress: readingSnapshot().progressByBook[id] || 0,
                readAt: new Date().toISOString()
              }
            });
            writeBookIdToUrl(id);
            setActiveBookId(id);
          }}
          onSetTheme={(theme) => updatePrefs({ theme })}
          onToggleMastered={toggleMastered}
          onShowToast={showToast}
        />
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </>
  );
};

export default App;
