import { useEffect, useRef, useState } from 'react';
import type { EbookItem } from '../types/ebook';

interface ProgressOptions {
  book: EbookItem;
  savedProgress: number;
  lastBlock?: string;
  save: (bookId: string, pct: number, blockId?: string) => void;
  notify: (message: string) => void;
}

// ReaderView is keyed by book ID, so each mount owns one reading session.
export function useReadingProgress({
  book, savedProgress, lastBlock, save, notify
}: ProgressOptions) {
  const [progress, setProgress] = useState(savedProgress);
  const restoredTarget = useRef<HTMLElement | null>();
  const interacted = useRef(false);
  const restoredY = useRef<number>();

  useEffect(() => {
    if (interacted.current) return;
    setProgress(savedProgress);
    const target = lastBlock ? document.getElementById(lastBlock) : null;
    if (restoredTarget.current === target) return;
    restoredTarget.current = target;
    if (target) {
      target.scrollIntoView({ behavior: 'instant', block: 'center' });
      if (!document.querySelector('dialog[open]')) notify('已回到上次阅读的段落');
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    // Instant scrolling moves synchronously, but its scroll event arrives later.
    restoredY.current = window.scrollY;
  }, [book.chapters, savedProgress, lastBlock, notify]);

  useEffect(() => {
    const blocks = Array.from(document.querySelectorAll<HTMLElement>('.reading-block'));
    let pending: { pct: number; blockId?: string } | undefined;
    let timer: number | undefined;

    function flush() {
      window.clearTimeout(timer);
      if (pending) {
        save(book.id, pending.pct, pending.blockId);
        pending = undefined;
      }
    }

    function onScroll() {
      if (window.scrollY === restoredY.current || document.querySelector('dialog[open]')) return;
      restoredY.current = undefined;
      interacted.current = true;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const anchor = window.innerHeight * 0.42;
      let index = blocks.findIndex(block => block.getBoundingClientRect().bottom > anchor);
      if (index < 0) index = Math.max(0, blocks.length - 1);
      const visible = blocks[index];
      let pct = 100;
      if (max > 0 && window.scrollY < max - 24) {
        if (visible) {
          const rect = visible.getBoundingClientRect();
          const within = rect.height ? Math.max(0, Math.min(1, (anchor - rect.top) / rect.height)) : 0;
          pct = Math.min(99, Math.max(1, Math.round((index + within) / blocks.length * 100)));
        } else {
          pct = Math.max(0, Math.min(100, Math.round(window.scrollY / max * 100)));
        }
      }
      setProgress(pct);
      pending = { pct, blockId: visible?.id };
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 300);
    }

    function beginScroll() {
      if (document.querySelector('dialog[open]')) return;
      interacted.current = true;
    }
    function onKey(event: KeyboardEvent) {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) beginScroll();
    }
    window.addEventListener('wheel', beginScroll, { passive: true });
    window.addEventListener('touchmove', beginScroll, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('wheel', beginScroll);
      window.removeEventListener('touchmove', beginScroll);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [book.id, book.chapters, save]);
  return progress;
}
