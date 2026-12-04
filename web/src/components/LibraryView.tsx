import React, { useState, useMemo } from 'react';
import { Plus, BookOpen, Youtube, Bookmark, Sparkles, Sun, Moon, Contrast, X, Copy } from 'lucide-react';
import { EbookItem, UserReadingStore, ThemeMode } from '../types/ebook';

interface LibraryViewProps {
  books: EbookItem[];
  store: UserReadingStore;
  onOpenBook: (bookId: string) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onToggleMastered: (conceptKey: string) => void;
  onShowToast: (msg: string) => void;
}

type LibTab = 'all' | 'transcript' | 'book' | 'vault';

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  store,
  onOpenBook,
  onSetTheme,
  onToggleMastered,
  onShowToast
}) => {
  const [tab, setTab] = useState<LibTab>('all');
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState('');

  // Count how many unmastered investment terms remain for THIS user in each book
  const termStatsByBook = useMemo(() => {
    const map: Record<string, { total: number; remaining: number }> = {};
    books.forEach(b => {
      const terms = Object.values(b.annotations).filter(a => a.type === 'term');
      const remaining = terms.filter(t => !store.masteredKeys.includes(t.conceptKey || t.id)).length;
      map[b.id] = { total: terms.length, remaining };
    });
    return map;
  }, [books, store.masteredKeys]);

  // All known concept details across library for the Personal Vault tab
  const conceptLookup = useMemo(() => {
    const m: Record<string, { term: string; cn: string; l1: string }> = {};
    books.forEach(b => {
      Object.values(b.annotations).forEach(a => {
        const key = a.conceptKey || a.id;
        if (!m[key]) m[key] = { term: a.term, cn: a.cn, l1: a.l1 };
      });
    });
    return m;
  }, [books]);

  const starredQuotes = useMemo(() => {
    return store.starredItems
      .filter(k => k.includes('::q::'))
      .map(k => {
        const [bookId, , qid] = k.split('::');
        const book = books.find(b => b.id === bookId);
        const quote = book?.quotes.find(q => q.id === qid);
        return book && quote ? { book, quote } : null;
      })
      .filter(Boolean) as { book: EbookItem; quote: EbookItem['quotes'][number] }[];
  }, [books, store.starredItems]);

  const filteredBooks = useMemo(() => {
    if (tab === 'transcript') return books.filter(b => b.docType === 'transcript');
    if (tab === 'book') return books.filter(b => b.docType === 'book');
    return books;
  }, [books, tab]);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['paper', 'eink', 'night'];
    const next = order[(order.indexOf(store.prefs.theme) + 1) % order.length];
    onSetTheme(next);
  };

  const handleExportVault = () => {
    const lines = ['# Ken · 个人认知沉淀', ''];
    if (starredQuotes.length) {
      lines.push('## 收藏金句', '');
      starredQuotes.forEach(({ book, quote }) => {
        lines.push(`> ${quote.text}\n>\n> ${quote.zh}\n> —— *${book.title}*`, '');
      });
    }
    if (store.masteredKeys.length) {
      lines.push('## 已掌握专业词表（跨书自动静音）', '');
      store.masteredKeys.forEach(k => {
        const info = conceptLookup[k];
        if (info) lines.push(`- **${info.term}**（${info.cn}）：${info.l1}`);
      });
      lines.push('');
    }
    navigator.clipboard?.writeText(lines.join('\n')).then(
      () => onShowToast('已复制 Markdown 词库与金句到剪贴板'),
      () => onShowToast('导出完成')
    );
  };

  return (
    <div className="library-shell">
      <header className="lib-header">
        <div>
          <div className="lib-brand-kicker">KEN READER · EXPAND GREAT WORKS TO YOUR KEN</div>
          <h1 className="lib-brand-title">Ken</h1>
        </div>
        <div className="lib-header-actions">
          <button
            className="quiet-btn"
            onClick={cycleTheme}
            title="切换纸张主题（暖纸 / 墨水 / 深夜）"
          >
            {store.prefs.theme === 'paper' && <Sun size={14} />}
            {store.prefs.theme === 'eink' && <Contrast size={14} />}
            {store.prefs.theme === 'night' && <Moon size={14} />}
            <span>
              {store.prefs.theme === 'paper' ? '暖纸' : store.prefs.theme === 'eink' ? '墨水' : '深夜'}
            </span>
          </button>
          <button className="quiet-btn primary" onClick={() => setImportOpen(true)}>
            <Plus size={14} />
            <span>导入视频 / 书籍</span>
          </button>
        </div>
      </header>

      <div className="lib-subbar">
        <div className="lib-tabs" role="tablist">
          <button className={`lib-tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
            全部 ({books.length})
          </button>
          <button
            className={`lib-tab ${tab === 'transcript' ? 'active' : ''}`}
            onClick={() => setTab('transcript')}
          >
            YouTube 访谈
          </button>
          <button className={`lib-tab ${tab === 'book' ? 'active' : ''}`} onClick={() => setTab('book')}>
            英文原著
          </button>
          <button className={`lib-tab ${tab === 'vault' ? 'active' : ''}`} onClick={() => setTab('vault')}>
            词库与金句 ({store.masteredKeys.length + starredQuotes.length})
          </button>
        </div>

        <div className="lib-stats">
          <span>画像：英语顺读 · 投资词全标</span>
          <span>·</span>
          <span>已掌握 {store.masteredKeys.length} 词</span>
        </div>
      </div>

      {tab !== 'vault' ? (
        <div className="book-list">
          {filteredBooks.map(book => {
            const pct = store.progressByBook[book.id] || 0;
            const stats = termStatsByBook[book.id];
            const masteredHere = stats.total - stats.remaining;
            return (
              <button key={book.id} className="book-row" onClick={() => onOpenBook(book.id)}>
                <div>
                  <div className="book-row-kicker">
                    <span className={`book-type-dot ${book.docType}`} />
                    <span>{book.docType === 'transcript' ? 'YouTube 长访谈' : '英文书籍 · V2 预览'}</span>
                    <span>·</span>
                    <span>{book.series}</span>
                    <span>·</span>
                    <span>{book.addedAt}</span>
                  </div>
                  <h2 className="book-row-title">{book.title}</h2>
                  <p className="book-row-sub">{book.subtitleZh}</p>
                  <div className="book-row-meta">
                    <span>{book.authors}</span>
                    <span>·</span>
                    <span>{book.durationOrLength}</span>
                    <span>·</span>
                    <span>{book.readingTime}</span>
                    <span>·</span>
                    <span>
                      {masteredHere > 0
                        ? `待学专业词 ${stats.remaining}/${stats.total}（已静音 ${masteredHere} 词）`
                        : `投资专业词 ${stats.total} 处`}
                    </span>
                  </div>
                </div>

                <div className="book-row-right">
                  <div className="book-progress-wrap">
                    <span className="book-progress-label">{pct > 0 ? `${pct}%` : '未开始'}</span>
                    <div className="book-progress-bar">
                      <div className="book-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="book-enter-hint">进入阅读 →</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <section>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <span className="aa-label" style={{ margin: 0 }}>
                已掌握的专业词（在所有新旧播客与书籍中自动静音 · {store.masteredKeys.length}）
              </span>
              <button className="quiet-btn" style={{ height: 28, fontSize: 12 }} onClick={handleExportVault}>
                <Copy size={12} />
                <span>复制 Markdown</span>
              </button>
            </div>
            {store.masteredKeys.length === 0 ? (
              <p className="margin-body" style={{ color: 'var(--ink-muted)' }}>
                你在阅读任何一期播客时，在右侧页边卡片点一下「✓ 已掌握」，该词会沉淀到这里，并在你书房里的其他播客/书籍中自动取消下划线。试试去第 1 期把{' '}
                <code>Sharpe ratio</code> 或 <code>drawdown</code> 标记已掌握，再打开第 2 期看效果。
              </p>
            ) : (
              <div className="chip-row">
                {store.masteredKeys.map(k => {
                  const info = conceptLookup[k];
                  return (
                    <button
                      key={k}
                      className="time-chip"
                      style={{ fontSize: 12, padding: '5px 10px' }}
                      onClick={() => {
                        onToggleMastered(k);
                        onShowToast(`已恢复标注「${info?.term || k}」`);
                      }}
                      title="点击恢复标注"
                    >
                      {info?.term || k} · {info?.cn || ''} ×
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section style={{ paddingTop: 22, borderTop: '1px solid var(--border-hairline)' }}>
            <span className="aa-label">跨书收藏金句（{starredQuotes.length}）</span>
            {starredQuotes.length === 0 ? (
              <p className="margin-body" style={{ color: 'var(--ink-muted)' }}>
                还没有收藏金句。阅读时打开左侧「索引 → 金句」或点击高亮金句即可收藏。
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {starredQuotes.map(({ book, quote }) => (
                  <div
                    key={`${book.id}-${quote.id}`}
                    className="idx-item"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface)' }}
                    onClick={() => onOpenBook(book.id)}
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-serif-en)',
                        fontStyle: 'italic',
                        fontSize: 16,
                        lineHeight: 1.5,
                        color: 'var(--ink-primary)',
                        marginBottom: 6
                      }}
                    >
                      “{quote.text}”
                    </div>
                    <div className="margin-body" style={{ fontSize: 13 }}>
                      {quote.zh}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 8 }}>
                      出自：{book.title}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Import Entry Modal (Previewing the real V1 -> V2 pipeline entry) */}
      {importOpen && (
        <div className="modal-backdrop" onClick={() => setImportOpen(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14.5, fontWeight: 500 }}>导入新材料并编译成精读电子书</span>
              <button className="chrome-btn" onClick={() => setImportOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <p className="margin-body" style={{ marginTop: 10, fontSize: 13 }}>
              粘贴 YouTube 长视频链接（V1）或上传英文字幕 / EPUB（V2），系统会按你的个人认知词库自动编译：原汁原味正文 + 投资专业词页边注 + 隐藏译文 + 立体索引。
            </p>
            <input
              className="modal-input"
              placeholder="https://www.youtube.com/watch?v=..."
              value={importUrl}
              onChange={e => setImportUrl(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 16 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Youtube size={13} /> 自动提取英文字幕
              </span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Sparkles size={13} /> 跳过已掌握 {store.masteredKeys.length} 词
              </span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <BookOpen size={13} /> 零篡改原文
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="quiet-btn" onClick={() => setImportOpen(false)}>
                取消
              </button>
              <button
                className="quiet-btn primary"
                onClick={() => {
                  setImportOpen(false);
                  setImportUrl('');
                  onShowToast('当前为视觉交互 Demo · 下一步即可接入真实 YouTube 字幕编译');
                }}
              >
                <Bookmark size={13} />
                <span>开始编译</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
