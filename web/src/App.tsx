import React, { useState, useCallback, useRef } from 'react';
import { LIBRARY_BOOKS } from './data/library';
import { useReadingStore } from './hooks/useReadingStore';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';

export const App: React.FC = () => {
  const {
    store,
    updatePrefs,
    toggleLayer,
    toggleMastered,
    toggleStarred,
    setBookProgress
  } = useReadingStore();

  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const activeBook = activeBookId
    ? LIBRARY_BOOKS.find(b => b.id === activeBookId) || null
    : null;

  return (
    <>
      {activeBook ? (
        <ReaderView
          book={activeBook}
          store={store}
          onBack={() => setActiveBookId(null)}
          onUpdatePrefs={updatePrefs}
          onToggleLayer={toggleLayer}
          onToggleMastered={toggleMastered}
          onToggleStarred={toggleStarred}
          onSetProgress={setBookProgress}
          onShowToast={showToast}
        />
      ) : (
        <LibraryView
          books={LIBRARY_BOOKS}
          store={store}
          onOpenBook={id => setActiveBookId(id)}
          onSetTheme={theme => updatePrefs({ theme })}
          onToggleMastered={toggleMastered}
          onShowToast={showToast}
        />
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </>
  );
};

export default App;
