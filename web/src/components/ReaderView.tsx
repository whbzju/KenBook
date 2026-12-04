import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  List,
  Play,
  Pause,
  X,
  Check,
  Star,
  Volume2,
  Languages
} from 'lucide-react';
import {
  EbookItem,
  UserReadingStore,
  ReaderPrefs,
  AnnType,
  AnnotationEntry,
  ReadingBlock
} from '../types/ebook';

interface ReaderViewProps {
  book: EbookItem;
  store: UserReadingStore;
  onBack: () => void;
  onUpdatePrefs: (patch: Partial<ReaderPrefs>) => void;
  onToggleLayer: (layer: AnnType) => void;
  onToggleMastered: (conceptKey: string) => void;
  onToggleStarred: (starKey: string) => void;
  onSetProgress: (bookId: string, pct: number) => void;
  onShowToast: (msg: string) => void;
}

type MarginCardState =
  | {
      kind: 'annotation';
      annId: string;
      top: number;
      pinned: boolean;
      isRepeat: boolean;
    }
  | {
      kind: 'translation';
      blockId: string;
      top: number;
    };

type IndexTab = 'outline' | 'quotes' | 'terms' | 'extensions';

const TYPE_LABEL: Record<AnnType, string> = {
  term: '投资术语',
  vocab: '语境表达',
  entity: '人物典故',
  note: '批注与呼应'
};

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  store,
  onBack,
  onUpdatePrefs,
  onToggleLayer,
  onToggleMastered,
  onToggleStarred,
  onSetProgress,
  onShowToast
}) => {
  const { prefs, masteredKeys, starredItems } = store;

  const [receded, setReceded] = useState(false);
  const [progress, setProgress] = useState(store.progressByBook[book.id] || 0);
  const [aaOpen, setAaOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [indexTab, setIndexTab] = useState<IndexTab>('outline');
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [flashBlockId, setFlashBlockId] = useState<string | null>(null);

  // Right-margin Marginalia state (never covers prose!)
  const [marginCard, setMarginCard] = useState<MarginCardState | null>(null);

  // Mini YouTube Audio Bar state (hidden until user taps a timestamp!)
  const [audioState, setAudioState] = useState<{
    open: boolean;
    playing: boolean;
    seconds: number;
    speakerLabel: string;
    speed: number;
  }>({
    open: false,
    playing: false,
    seconds: book.chapters[0]?.seconds || 0,
    speakerLabel: book.authors,
    speed: 1.0
  });

  const spreadRef = useRef<HTMLDivElement | null>(null);
  const hoverOpenTimer = useRef<number | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);
  const lastScrollY = useRef(0);

  // Scroll to top when opening book
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [book.id]);

  // Scroll progress & chrome auto-recede
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (y / max) * 100)) : 100;
      setProgress(pct);
      onSetProgress(book.id, pct);

      if (!aaOpen && !indexOpen && y > 160 && y > lastScrollY.current + 6) {
        setReceded(true);
      } else if (y < lastScrollY.current - 8 || y < 100) {
        setReceded(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [book.id, aaOpen, indexOpen, onSetProgress]);

  // Simulated audio playback ticker
  useEffect(() => {
    if (!audioState.open || !audioState.playing) return;
    const total = book.totalSeconds || 2880;
    const id = window.setInterval(() => {
      setAudioState(prev => {
        if (!prev.playing) return prev;
        const next = prev.seconds + prev.speed;
        return next >= total ? { ...prev, seconds: total, playing: false } : { ...prev, seconds: next };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [audioState.open, audioState.playing, audioState.speed, book.totalSeconds]);

  // Keyboard shortcuts: I (Index), T (Bilingual), P (Pure), Esc (Close)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        setAaOpen(false);
        setIndexOpen(false);
        setMarginCard(null);
      } else if (k === 'i') {
        setIndexOpen(v => !v);
      } else if (k === 'p') {
        const next = !prefs.pureMode;
        onUpdatePrefs({ pureMode: next });
        if (next) setMarginCard(null);
        onShowToast(next ? '已进入纯净原文模式' : '已恢复辅助注释层');
      } else if (k === 't') {
        const nextMode = prefs.translationMode === 'bilingual' ? 'hidden' : 'bilingual';
        onUpdatePrefs({ translationMode: nextMode });
        setMarginCard(null);
        onShowToast(nextMode === 'bilingual' ? '已切换至稳定双栏对照' : '已隐藏全篇译文');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prefs.pureMode, prefs.translationMode, onUpdatePrefs, onShowToast]);

  // Compute occurrences map for every annotation in this book
  const occurrencesByAnn = useMemo(() => {
    const map: Record<string, { blockId: string; time?: string; speaker?: string }[]> = {};
    book.chapters.forEach(ch => {
      ch.blocks.forEach(b => {
        const joined = b.paragraphs.join(' ');
        Object.keys(book.annotations).forEach(aid => {
          if (joined.includes(`{{ann:${aid}|`)) {
            if (!map[aid]) map[aid] = [];
            map[aid].push({ blockId: b.id, time: b.timestamp, speaker: b.speaker });
          }
        });
      });
    });
    return map;
  }, [book]);

  const computeMarginTop = useCallback((el: HTMLElement): number => {
    if (!spreadRef.current) return 0;
    const spreadTop = spreadRef.current.getBoundingClientRect().top;
    const elTop = el.getBoundingClientRect().top;
    return Math.max(0, elTop - spreadTop - 10);
  }, []);

  const isAnnVisible = useCallback(
    (ann: AnnotationEntry) => {
      if (prefs.pureMode) return false;
      if (!prefs.layers[ann.type]) return false;
      const key = ann.conceptKey || ann.id;
      if (masteredKeys.includes(key)) return false;
      return true;
    },
    [prefs.pureMode, prefs.layers, masteredKeys]
  );

  const handleAnnEnter = (annId: string, isRepeat: boolean, target: HTMLElement) => {
    const ann = book.annotations[annId];
    if (!ann || !isAnnVisible(ann)) return;
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    // Don't overwrite a pinned deep-dive card on casual hover
    if (marginCard?.kind === 'annotation' && marginCard.pinned) return;

    hoverOpenTimer.current = window.setTimeout(() => {
      setMarginCard({
        kind: 'annotation',
        annId,
        top: computeMarginTop(target),
        pinned: false,
        isRepeat
      });
    }, 170); // Gentle 170ms delay eliminates accidental hover flicker!
  };

  const handleAnnLeave = () => {
    if (hoverOpenTimer.current) clearTimeout(hoverOpenTimer.current);
    hoverCloseTimer.current = window.setTimeout(() => {
      setMarginCard(prev => {
        if (!prev) return null;
        if (prev.kind === 'annotation' && !prev.pinned) return null;
        return prev;
      });
    }, 240);
  };

  const handleAnnClick = (annId: string, isRepeat: boolean, target: HTMLElement) => {
    const ann = book.annotations[annId];
    if (!ann || !isAnnVisible(ann)) return;
    if (hoverOpenTimer.current) clearTimeout(hoverOpenTimer.current);
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    setMarginCard({
      kind: 'annotation',
      annId,
      top: computeMarginTop(target),
      pinned: true,
      isRepeat
    });
  };

  const handleToggleBlockZhMargin = (block: ReadingBlock, triggerEl: HTMLElement) => {
    if (marginCard?.kind === 'translation' && marginCard.blockId === block.id) {
      setMarginCard(null);
      return;
    }
    setMarginCard({
      kind: 'translation',
      blockId: block.id,
      top: computeMarginTop(triggerEl)
    });
  };

  const jumpToBlock = (blockId: string) => {
    const el = document.getElementById(blockId);
    if (!el) return;
    setIndexOpen(false);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlashBlockId(null);
    window.setTimeout(() => setFlashBlockId(blockId), 30);
    window.setTimeout(() => setFlashBlockId(null), 1900);
  };

  const startAudioAt = (block: ReadingBlock) => {
    setAudioState(prev => ({
      ...prev,
      open: true,
      playing: true,
      seconds: block.seconds || 0,
      speakerLabel: block.speaker ? `${block.speaker} · ${book.series}` : book.title
    }));
  };

  // Render rich prose paragraphs with disciplined underline budget:
  // within each chapter, only underline a concept on its FIRST appearance!
  const renderRichParagraph = (raw: string, seenInChapter: Set<string>, seenInBook: Set<string>) => {
    const parts: React.ReactNode[] = [];
    const tokenRe = /\{\{(ann|quote):([^|]+)\|([^}]+)\}\}/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let keyCounter = 0;

    while ((match = tokenRe.exec(raw)) !== null) {
      if (match.index > lastIdx) {
        parts.push(raw.slice(lastIdx, match.index));
      }
      const [, kind, id, text] = match;
      if (kind === 'quote') {
        parts.push(
          <span
            key={`q-${keyCounter++}`}
            className="quote-span"
            onClick={() => {
              if (prefs.pureMode) return;
              setIndexTab('quotes');
              setIndexOpen(true);
            }}
            title="核心金句 · 点击查看全篇呼应"
          >
            {text}
          </span>
        );
      } else {
        const ann = book.annotations[id];
        if (!ann || !isAnnVisible(ann)) {
          parts.push(text);
        } else {
          const conceptKey = ann.conceptKey || ann.id;
          const alreadyInChapter = seenInChapter.has(conceptKey);
          const isRepeatAcrossChapters = seenInBook.has(conceptKey);
          seenInChapter.add(conceptKey);
          seenInBook.add(conceptKey);

          // Disciplined density: don't clutter the same chapter with duplicate underlines
          if (alreadyInChapter && ann.type !== 'note') {
            parts.push(text);
          } else {
            const isActive = marginCard?.kind === 'annotation' && marginCard.annId === id;
            parts.push(
              <span
                key={`a-${keyCounter++}`}
                className={`ann ${isActive ? 'active' : ''}`}
                data-type={ann.type}
                onMouseEnter={e => handleAnnEnter(id, isRepeatAcrossChapters, e.currentTarget)}
                onMouseLeave={handleAnnLeave}
                onClick={e => {
                  e.stopPropagation();
                  handleAnnClick(id, isRepeatAcrossChapters, e.currentTarget);
                }}
              >
                {text}
              </span>
            );
          }
        }
      }
      lastIdx = tokenRe.lastIndex;
    }

    if (lastIdx < raw.length) {
      parts.push(raw.slice(lastIdx));
    }
    return parts;
  };

  // Build lookup of blocks for translation margin card
  const blockMap = useMemo(() => {
    const m: Record<string, ReadingBlock> = {};
    book.chapters.forEach(ch => ch.blocks.forEach(b => (m[b.id] = b)));
    return m;
  }, [book]);

  const seenInBook = new Set<string>();
  const isBilingual = prefs.translationMode === 'bilingual';

  return (
    <div
      className={prefs.pureMode ? 'pure-mode' : ''}
      onClick={() => {
        if (aaOpen) setAaOpen(false);
      }}
    >
      {/* Razor-thin reading progress line */}
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {/* Zero-Noise Floating Corner Chrome (Auto-recedes on downward scroll) */}
      <header className={`reader-chrome ${receded ? 'receded' : ''}`}>
        <div className="chrome-group">
          <button className="chrome-btn" onClick={onBack} title="返回我的书房">
            <ArrowLeft size={14} />
            <span>书房</span>
          </button>
          <button
            className={`chrome-btn ${indexOpen ? 'active' : ''}`}
            onClick={() => setIndexOpen(v => !v)}
            title="目录与立体索引 (I)"
          >
            <List size={14} />
            <span>索引</span>
          </button>
        </div>

        <div className="chrome-group">
          {prefs.pureMode && <span className="chrome-indicator">纯净原文</span>}
          {isBilingual && <span className="chrome-indicator">双栏对照</span>}
          <button
            className={`chrome-btn ${isBilingual ? 'active' : ''}`}
            onClick={() => {
              const next = isBilingual ? 'hidden' : 'bilingual';
              onUpdatePrefs({ translationMode: next });
              setMarginCard(null);
            }}
            title="切换全篇左右双栏译文 (T)"
          >
            <Languages size={14} />
          </button>
          <button
            className={`chrome-btn ${aaOpen ? 'active' : ''}`}
            onClick={e => {
              e.stopPropagation();
              setAaOpen(v => !v);
            }}
            title="排版、纸张主题与图层开关"
          >
            <span style={{ fontFamily: 'var(--font-serif-en)', fontSize: 15 }}>Aa</span>
          </button>
        </div>
      </header>

      {/* Aa Reading Preferences & Layer Toggles Sheet */}
      {aaOpen && (
        <div className="aa-sheet" onClick={e => e.stopPropagation()}>
          <div className="aa-sec">
            <span className="aa-label">纸张主题</span>
            <div className="aa-grid-3">
              {(
                [
                  ['paper', '暖纸'],
                  ['eink', '墨水'],
                  ['night', '深夜']
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  className={`aa-choice ${prefs.theme === mode ? 'active' : ''}`}
                  onClick={() => onUpdatePrefs({ theme: mode })}
                >
                  <span className={`swatch ${mode}`} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="aa-sec">
            <span className="aa-label">字体与字号</span>
            <div className="aa-grid-2" style={{ marginBottom: 8 }}>
              <button
                className={`aa-choice ${prefs.font === 'serif' ? 'active' : ''}`}
                style={{ fontFamily: 'var(--font-serif-en)' }}
                onClick={() => onUpdatePrefs({ font: 'serif' })}
              >
                衬线 · 书卷
              </button>
              <button
                className={`aa-choice ${prefs.font === 'sans' ? 'active' : ''}`}
                onClick={() => onUpdatePrefs({ font: 'sans' })}
              >
                无衬线 · 清晰
              </button>
            </div>
            <div className="aa-grid-3">
              {(
                [
                  ['sm', '小'],
                  ['md', '标准'],
                  ['lg', '大']
                ] as const
              ).map(([sz, label]) => (
                <button
                  key={sz}
                  className={`aa-choice ${prefs.size === sz ? 'active' : ''}`}
                  onClick={() => onUpdatePrefs({ size: sz })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="aa-sec">
            <span className="aa-label">阅读辅助层（可按需静默开关）</span>
            <div className="layer-list">
              <button
                className="layer-row"
                onClick={() => {
                  const next = !prefs.pureMode;
                  onUpdatePrefs({ pureMode: next });
                  if (next) setMarginCard(null);
                }}
              >
                <span className="layer-left">纯净原文（隐去一切划线）</span>
                <span className={`switch-pill ${prefs.pureMode ? 'on' : ''}`} />
              </button>

              {(
                [
                  ['term', '投资专业词汇', 'var(--c-term)'],
                  ['vocab', '语境地道表达', 'var(--c-vocab)'],
                  ['entity', '人物与历史典故', 'var(--c-entity)'],
                  ['note', '批注与前文呼应', 'var(--c-note)']
                ] as const
              ).map(([key, label, color]) => (
                <button key={key} className="layer-row" onClick={() => onToggleLayer(key)}>
                  <span className="layer-left">
                    <span className="layer-dot" style={{ background: color }} />
                    <span>{label}</span>
                  </span>
                  <span className={`switch-pill ${!prefs.pureMode && prefs.layers[key] ? 'on' : ''}`} />
                </button>
              ))}
            </div>
          </div>

          <div className="aa-sec">
            <span className="aa-label">中文译文呈现</span>
            <div className="aa-grid-2">
              <button
                className={`aa-choice ${!isBilingual ? 'active' : ''}`}
                onClick={() => onUpdatePrefs({ translationMode: 'hidden' })}
              >
                默认隐藏 · 点「译」页边看
              </button>
              <button
                className={`aa-choice ${isBilingual ? 'active' : ''}`}
                onClick={() => {
                  onUpdatePrefs({ translationMode: 'bilingual' });
                  setMarginCard(null);
                }}
              >
                稳定左右双栏对照
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Left Stereoscopic Index Drawer */}
      {indexOpen && (
        <>
          <div className="drawer-scrim" onClick={() => setIndexOpen(false)} />
          <aside className="index-drawer">
            <div className="drawer-head">
              <span style={{ fontSize: 13.5, fontWeight: 500 }}>立体索引</span>
              <button className="chrome-btn" onClick={() => setIndexOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="drawer-tabs">
              {(
                [
                  ['outline', '大纲'],
                  ['quotes', '金句'],
                  ['terms', '术语'],
                  ['extensions', '延伸']
                ] as const
              ).map(([t, label]) => (
                <button
                  key={t}
                  className={`drawer-tab ${indexTab === t ? 'active' : ''}`}
                  onClick={() => setIndexTab(t)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="drawer-body">
              {indexTab === 'outline' &&
                book.chapters.map(ch => (
                  <div
                    key={ch.id}
                    className="idx-item"
                    onClick={() => {
                      setIndexOpen(false);
                      document.getElementById(ch.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        color: 'var(--ink-muted)',
                        marginBottom: 4
                      }}
                    >
                      <span>{ch.number}</span>
                      <span>{ch.timestamp || ''}</span>
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-serif-en)',
                        fontSize: 15,
                        fontWeight: 500,
                        marginBottom: 4
                      }}
                    >
                      {ch.title}
                    </div>
                    <div className="margin-body" style={{ fontSize: 12.5 }}>
                      {ch.gistZh}
                    </div>
                  </div>
                ))}

              {indexTab === 'quotes' &&
                book.quotes.map(q => {
                  const starKey = `${book.id}::q::${q.id}`;
                  const starred = starredItems.includes(starKey);
                  return (
                    <div
                      key={q.id}
                      className="idx-item"
                      style={{ borderColor: 'var(--border-hairline)', marginBottom: 10 }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 6
                        }}
                      >
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{q.motif}</span>
                        <button
                          className={`margin-action ${starred ? 'active' : ''}`}
                          onClick={() => {
                            onToggleStarred(starKey);
                            onShowToast(starred ? '已取消收藏' : '已收藏到我的金句库');
                          }}
                        >
                          {starred ? '★ 已收藏' : '☆ 收藏'}
                        </button>
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--font-serif-en)',
                          fontStyle: 'italic',
                          fontSize: 14.5,
                          lineHeight: 1.5,
                          marginBottom: 6
                        }}
                      >
                        “{q.text}”
                      </div>
                      <div className="margin-body" style={{ fontSize: 12.5 }}>
                        {q.zh}
                      </div>
                      <div className="chip-row">
                        {q.occurrences.map(o => (
                          <button
                            key={`${q.id}-${o.turnId}`}
                            className="time-chip"
                            onClick={() => jumpToBlock(o.turnId)}
                          >
                            {o.time ? `${o.time} · ` : ''}
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}

              {indexTab === 'terms' &&
                Object.values(book.annotations)
                  .filter(a => a.type === 'term')
                  .map(a => {
                    const key = a.conceptKey || a.id;
                    const mastered = masteredKeys.includes(key);
                    return (
                      <div
                        key={a.id}
                        className="idx-item"
                        onClick={() => {
                          if (a.firstTurnId) jumpToBlock(a.firstTurnId);
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 11,
                            color: 'var(--ink-muted)',
                            marginBottom: 3
                          }}
                        >
                          <span style={{ fontFamily: 'var(--font-mono)' }}>{a.firstTime || ''}</span>
                          <button
                            className="margin-action"
                            onClick={e => {
                              e.stopPropagation();
                              onToggleMastered(key);
                              onShowToast(
                                mastered
                                  ? `已恢复标注「${a.term}」`
                                  : `已掌握「${a.term}」· 跨书自动静音`
                              );
                            }}
                          >
                            {mastered ? '✓ 已掌握' : '标为已掌握'}
                          </button>
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-serif-en)',
                            fontSize: 15,
                            fontWeight: 500,
                            opacity: mastered ? 0.5 : 1,
                            marginBottom: 3
                          }}
                        >
                          {a.term}
                        </div>
                        <div className="margin-body" style={{ fontSize: 12.5 }}>
                          {a.cn} — {a.l1}
                        </div>
                      </div>
                    );
                  })}

              {indexTab === 'extensions' &&
                (book.extensions.length === 0 ? (
                  <p className="margin-body" style={{ color: 'var(--ink-muted)' }}>
                    本篇暂无额外提及的书目或历史案例。
                  </p>
                ) : (
                  book.extensions.map(ex => (
                    <div key={ex.annId} className="idx-item" onClick={() => jumpToBlock(ex.turnId)}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 11,
                          color: 'var(--ink-muted)',
                          marginBottom: 4
                        }}
                      >
                        <span>{ex.kind}</span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{ex.time || ''}</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif-en)', fontSize: 14.5, fontWeight: 500, marginBottom: 4 }}>
                        {ex.title}
                      </div>
                      <div className="margin-body" style={{ fontSize: 12.5 }}>
                        {ex.summary}
                      </div>
                    </div>
                  ))
                ))}
            </div>
          </aside>
        </>
      )}

      {/* Main Editorial Reading Stage */}
      <main className="reader-stage">
        <div className={`reader-spread ${isBilingual ? 'bilingual' : ''}`} ref={spreadRef}>
          {/* Left-Center Calm Reading Column */}
          <div>
            {/* Restrained Printed Title Page */}
            <header className="title-page">
              <div className="title-kicker">
                {book.docType === 'transcript' ? `${book.series} · TRANSCRIPT` : `${book.series}`}
              </div>
              <h1>{book.title}</h1>
              <div className="title-meta">
                <span>{book.authors}</span>
                <span>·</span>
                <span>{book.durationOrLength}</span>
                <span>·</span>
                <span>{book.readingTime}</span>
                <span>·</span>
                <button className="briefing-link" onClick={() => setBriefingOpen(v => !v)}>
                  {briefingOpen ? '收起开篇脉络' : '30 秒开篇脉络'}
                </button>
              </div>
              {briefingOpen && (
                <div className="briefing-inline">
                  <ul>
                    {book.briefing.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </header>

            {/* Chapters */}
            {book.chapters.map((ch, chIdx) => {
              const seenInChapter = new Set<string>();
              return (
                <section key={ch.id} id={ch.id} className="chapter">
                  <div className="chapter-header">
                    <div className="chapter-num">
                      {ch.number}
                      {ch.timestamp ? `  ·  ${ch.timestamp}` : ''}
                    </div>
                    <h2>{ch.title}</h2>
                    <p className="chapter-gist">{ch.gistZh}</p>
                  </div>

                  {ch.blocks.map((block, bIdx) => {
                    const isZhPinned = marginCard?.kind === 'translation' && marginCard.blockId === block.id;
                    const isBookOpening = book.docType === 'book' && chIdx === 0 && bIdx === 0;

                    return (
                      <article
                        key={block.id}
                        id={block.id}
                        className={`reading-block ${flashBlockId === block.id ? 'flash' : ''} ${
                          isZhPinned ? 'zh-pinned' : ''
                        }`}
                      >
                        {/* Whisper-quiet left gutter translation button (only in single-column mode) */}
                        {!isBilingual && (
                          <div className="block-gutter">
                            <button
                              className={`gutter-zh-btn ${isZhPinned ? 'active' : ''}`}
                              onClick={e => {
                                e.stopPropagation();
                                handleToggleBlockZhMargin(block, e.currentTarget);
                              }}
                              title="在右侧页边静默展开本段完整译文（不推挤正文）"
                            >
                              译
                            </button>
                          </div>
                        )}

                        {/* The Paris Review style speaker line — NO cards, NO pills */}
                        {book.docType === 'transcript' && block.speaker && (
                          <div className="speaker-line">
                            <span className={`speaker-label ${block.role || 'guest'}`}>{block.speaker}</span>
                            {block.timestamp && (
                              <button
                                className="time-trigger"
                                onClick={() => startAudioAt(block)}
                                title={`原地试听 ${block.timestamp} 原声片段`}
                              >
                                <Volume2 size={11} />
                                <span>{block.timestamp}</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Original Unedited Prose (or Stable Bilingual Spread) */}
                        {isBilingual ? (
                          <div className="bilingual-row">
                            <div className="prose-body">
                              {block.paragraphs.map((p, i) => (
                                <p key={i} className={isBookOpening && i === 0 ? 'book-first-para' : ''}>
                                  {renderRichParagraph(p, seenInChapter, seenInBook)}
                                </p>
                              ))}
                            </div>
                            <div className="bilingual-zh">
                              {block.translationZh.map((zh, i) => (
                                <p key={i}>{zh}</p>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="prose-body">
                            {block.paragraphs.map((p, i) => (
                              <p key={i} className={isBookOpening && i === 0 ? 'book-first-para' : ''}>
                                {renderRichParagraph(p, seenInChapter, seenInBook)}
                              </p>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </section>
              );
            })}

            <footer
              style={{
                marginTop: 72,
                paddingTop: 28,
                borderTop: '1px solid var(--border-hairline)',
                fontSize: 12.5,
                color: 'var(--ink-muted)',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12
              }}
            >
              <span>正文 100% 忠于原声 · 悬停词句看页边旁注 · 鼠标移至段左点「译」不遮正文看译文</span>
              <button className="briefing-link" onClick={onBack}>
                ← 返回书房
              </button>
            </footer>
          </div>

          {/* Right Paper Margin — True Marginalia (NEVER obscures prose!) */}
          {!isBilingual && (
            <aside className="margin-lane" aria-live="polite">
              {marginCard?.kind === 'annotation' &&
                (() => {
                  const ann = book.annotations[marginCard.annId];
                  if (!ann) return null;
                  const conceptKey = ann.conceptKey || ann.id;
                  const isMastered = masteredKeys.includes(conceptKey);
                  const starKey = `${book.id}::ann::${ann.id}`;
                  const isStarred = starredItems.includes(starKey);
                  const mentions = occurrencesByAnn[ann.id] || [];
                  const hasDeep = Boolean(ann.l2Mechanism || ann.l2Context || ann.l2Analogy || ann.l2Counter);

                  return (
                    <div
                      className={`margin-card type-${ann.type}`}
                      style={{ top: marginCard.top }}
                      onMouseEnter={() => {
                        if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
                      }}
                      onMouseLeave={handleAnnLeave}
                    >
                      <div className="margin-head">
                        <span className="margin-term">{ann.term}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="margin-tag">{TYPE_LABEL[ann.type]}</span>
                          {marginCard.pinned && (
                            <button
                              className="margin-action"
                              onClick={() => setMarginCard(null)}
                              title="收起旁注 (Esc)"
                              style={{ padding: 2 }}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="margin-cn">{ann.cn}</div>

                      {marginCard.isRepeat && ann.firstTurnId && (
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 8 }}>
                          ↻ 首次出现于{' '}
                          <button
                            className="briefing-link"
                            style={{ fontSize: 11 }}
                            onClick={() => jumpToBlock(ann.firstTurnId!)}
                          >
                            {ann.firstTime} ↗
                          </button>
                        </div>
                      )}

                      {ann.jumpTurnId && (
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 8 }}>
                          ↩ 呼应前文{' '}
                          <button
                            className="briefing-link"
                            style={{ fontSize: 11 }}
                            onClick={() => jumpToBlock(ann.jumpTurnId!)}
                          >
                            {ann.jumpTime} ↗
                          </button>
                        </div>
                      )}

                      <p className="margin-body">{ann.l1}</p>

                      {/* Pinned L2 Deep Dive unfolds cleanly right inside the margin */}
                      {marginCard.pinned && (
                        <>
                          {ann.l2Mechanism && (
                            <div className="margin-deep-block">
                              <div className="margin-deep-label">底层机制</div>
                              <p className="margin-body">{ann.l2Mechanism}</p>
                            </div>
                          )}
                          {ann.l2Context && (
                            <div className="margin-deep-block">
                              <div className="margin-deep-label">本文语境</div>
                              <p className="margin-body">{ann.l2Context}</p>
                            </div>
                          )}
                          {ann.l2Analogy && (
                            <div className="margin-deep-block">
                              <div className="margin-deep-label">直观类比</div>
                              <p className="margin-body">{ann.l2Analogy}</p>
                            </div>
                          )}
                          {ann.l2Counter && <div className="margin-counter">{ann.l2Counter}</div>}
                          {mentions.length > 1 && (
                            <div className="margin-deep-block">
                              <div className="margin-deep-label">本篇出现位置</div>
                              <div className="chip-row">
                                {mentions.map(m => (
                                  <button
                                    key={m.blockId}
                                    className="time-chip"
                                    onClick={() => jumpToBlock(m.blockId)}
                                  >
                                    {m.time || '查看'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      <div className="margin-foot">
                        <div style={{ display: 'flex', gap: 4 }}>
                          {!marginCard.pinned && hasDeep ? (
                            <button
                              className="margin-action"
                              onClick={() => setMarginCard({ ...marginCard, pinned: true })}
                            >
                              展开深读 ↓
                            </button>
                          ) : (
                            <button className="margin-action" onClick={() => setMarginCard(null)}>
                              收起
                            </button>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            className={`margin-action ${isStarred ? 'active' : ''}`}
                            onClick={() => {
                              onToggleStarred(starKey);
                              onShowToast(isStarred ? '已取消收藏' : '已收藏到词库');
                            }}
                            title="收藏此卡片"
                          >
                            <Star size={12} fill={isStarred ? 'currentColor' : 'none'} />
                          </button>

                          {(ann.type === 'term' || ann.type === 'vocab') && (
                            <button
                              className={`margin-action ${isMastered ? 'active' : ''}`}
                              onClick={() => {
                                onToggleMastered(conceptKey);
                                setMarginCard(null);
                                onShowToast(`已掌握「${ann.term}」· 全书房自动静音`);
                              }}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              <Check size={12} />
                              <span>已掌握</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Zero-Layout-Shift Paragraph Translation in the Right Margin! */}
              {marginCard?.kind === 'translation' &&
                (() => {
                  const blk = blockMap[marginCard.blockId];
                  if (!blk) return null;
                  return (
                    <div className="margin-card type-zh" style={{ top: marginCard.top }}>
                      <div className="margin-head">
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)' }}>
                          本段完整译文{blk.timestamp ? ` · ${blk.timestamp}` : ''}
                        </span>
                        <button className="margin-action" onClick={() => setMarginCard(null)}>
                          <X size={13} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {blk.translationZh.map((p, i) => (
                          <p key={i} className="margin-body">
                            {p}
                          </p>
                        ))}
                      </div>
                    </div>
                  );
                })()}
            </aside>
          )}
        </div>
      </main>

      {/* Bottom Mini YouTube Original Audio Bar (Only appears when user clicks a timestamp) */}
      {audioState.open && book.docType === 'transcript' && (
        <div className="audio-dock">
          <button
            className="audio-play-btn"
            onClick={() => setAudioState(prev => ({ ...prev, playing: !prev.playing }))}
            title={audioState.playing ? '暂停原声' : '播放原声'}
          >
            {audioState.playing ? <Pause size={14} /> : <Play size={14} style={{ marginLeft: 1 }} />}
          </button>
          <div className="audio-meta">
            <div className="audio-title">原声同步试听（Demo 模拟） · {audioState.speakerLabel}</div>
            <div
              className="audio-bar"
              onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                setAudioState(prev => ({ ...prev, seconds: ratio * (book.totalSeconds || 2880) }));
              }}
            >
              <div
                className="audio-bar-fill"
                style={{ width: `${(audioState.seconds / (book.totalSeconds || 2880)) * 100}%` }}
              />
            </div>
          </div>
          <span className="audio-time">
            {formatSec(audioState.seconds)} / {formatSec(book.totalSeconds || 2880)}
          </span>
          <button
            className="margin-action"
            style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
            onClick={() =>
              setAudioState(prev => ({
                ...prev,
                speed: prev.speed === 1 ? 1.25 : prev.speed === 1.25 ? 1.5 : 1
              }))
            }
          >
            {audioState.speed}×
          </button>
          <button
            className="margin-action"
            onClick={() => setAudioState(prev => ({ ...prev, open: false, playing: false }))}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
