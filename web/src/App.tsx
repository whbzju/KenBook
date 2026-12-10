import { changeReading } from './api/reading-state';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { cachedBook, cachedShelf, getBook, getShelf, saveBook, saveShelf } from './api/library';
import { useReadingStore } from './hooks/useReadingStore';
import type { BookSummary, EbookItem } from './types/ebook';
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

  const [activeBookId, setActiveBookId] = useState<string | null>(readBookIdFromUrl);
  const [books, setBooks] = useState<BookSummary[]>(cachedShelf);
  const shelfRequest = useRef(0);
  const refreshBooks = useCallback(async () => {
    const id = ++shelfRequest.current;
    try {
      const shelf = await getShelf();
      if (id === shelfRequest.current) {
        setBooks(shelf);
        saveShelf(shelf);
      }
    } catch {
      /* The last shelf remains available offline. */
    }
  }, []);
  useEffect(() => {
    if (activeBookId) return;
    void refreshBooks();
    window.addEventListener('online', refreshBooks);
    window.addEventListener('focus', refreshBooks);
    return () => {
      shelfRequest.current++;
      window.removeEventListener('online', refreshBooks);
      window.removeEventListener('focus', refreshBooks);
    };
  }, [activeBookId, refreshBooks]);

  const [detail, setDetail] = useState<EbookItem>();
  const [detailError, setDetailError] = useState('');
  const [detailRevision, setDetailRevision] = useState(0);
  const refreshDetail = useCallback(() => setDetailRevision(value => value + 1), []);
  useEffect(() => {
    if (!activeBookId) {
      setDetail(undefined);
      return;
    }
    let active = true;
    setDetailError('');
    const offlineBook = cachedBook(activeBookId);
    setDetail(current => current?.id === activeBookId ? current : offlineBook);
    getBook(activeBookId).then(book => {
      if (!active) return;
      saveBook(book);
      setDetail(book);
    }).catch(error => {
      if (!active) return;
      if (error.status === 404) setDetail(undefined);
      setDetailError(error.message);
    });
    window.addEventListener('online', refreshDetail);
    return () => {
      active = false;
      window.removeEventListener('online', refreshDetail);
    };
  }, [activeBookId, detailRevision, refreshDetail]);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const onPopState = () => setActiveBookId(readBookIdFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateBook = useCallback((id: string | null) => {
    writeBookIdToUrl(id);
    setActiveBookId(id);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const activeBook = detail?.id === activeBookId ? detail : undefined;

  return (
    <>
      {activeBook ? (
        <ReaderView
          key={activeBook.id}
          book={activeBook}
          onRefresh={refreshDetail}
          store={store}
          onBack={() => navigateBook(null)}
          onUpdatePrefs={updatePrefs}
          onToggleLayer={toggleLayer}
          onToggleMastered={toggleMastered}
          onToggleStarred={toggleStarred}
          onSetProgress={setBookProgress}
          onShowToast={showToast}
        />
      ) : activeBookId ? (
        <div
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--ink-muted)',
            fontSize: 13.5
          }}
        >
          {detailError ? <div role="alert">{detailError}
            <button className="quiet-btn" onClick={refreshDetail}>重试</button>
            <button className="quiet-btn" onClick={() => navigateBook(null)}>返回书房</button>
          </div> : '正在打开精读本…'}
        </div>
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
                readAt: new Date().toISOString()
              }
            });
            navigateBook(id);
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
