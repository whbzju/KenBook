import { getUser, submit } from '../api/client';
import { ImportModal } from './ImportModal';
import { SettingsModal } from './SettingsModal';
import { JobQueue } from './JobQueue';
import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Sun, Moon, Contrast, Copy, Settings } from 'lucide-react';
import { EbookItem, UserReadingStore, ThemeMode } from '../types/ebook';

interface LibraryViewProps {
  books: EbookItem[];
  onRefresh: () => void;
  store: UserReadingStore;
  onOpenBook: (bookId: string) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onToggleMastered: (conceptKey: string) => void;
  onShowToast: (msg: string) => void;
}

type LibTab = 'all' | 'transcript' | 'book' | 'vault';

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  onRefresh,
  store,
  onOpenBook,
  onSetTheme,
  onToggleMastered,
  onShowToast
}) => {
  const [tab, setTab] = useState<LibTab>('all');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [domains, setDomains] = useState('');
  useEffect(() => { getUser().then(u => setDomains(u.profile.learningDomains.join(' · '))).catch(()=>{}); }, [settingsOpen]);
  async function manage(book: EbookItem, remove: boolean) {
    if (remove && !window.confirm('从本地书库删除《'+book.title+'》？')) return;
    try {
      const path='/books/'+encodeURIComponent(book.id);
      await submit(remove?path:path+'/recompile',undefined,remove?'DELETE':'POST');
      setRevision(n=>n+1);
      onShowToast(remove?'书目已删除':'已加入编译队列');
    } catch(e) { onShowToast((e as Error).message); }
  }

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

  const starredCards = store.starredItems.flatMap(key => {
    const [id, type, annId] = key.split('::');
    const book = books.find(b => b.id === id);
    const ann = book?.annotations[annId];
    return type === 'ann' && book && ann ? [{book, ann}] : [];
  });

  const filteredBooks = useMemo(() => {
    const items=books.filter(b=>tab==='all' || tab==='vault' || b.docType===tab);
    const recent=(b:EbookItem)=>Math.max(Date.parse(store.lastReadAtByBook?.[b.id] || '') || 0, Date.parse(b.addedAt) || 0);
    return items.sort((a,b)=>recent(b)-recent(a));
  }, [books, tab, store.lastReadAtByBook]);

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
    if (starredCards.length) {
      lines.push('## 收藏深读卡片', '');
      for (const {book,ann} of starredCards) lines.push('### '+ann.term+' · '+ann.cn, ann.l1,
        ...[ann.l2Mechanism,ann.l2Context,ann.l2Analogy,ann.l2Counter].filter((v):v is string=>!!v), '出自 '+book.title, '');
    }
    if (store.masteredKeys.length) {
      lines.push('## 已掌握专业词表（跨书自动静音）', '');
      store.masteredKeys.forEach(k => {
        const info = conceptLookup[k];
        if (!info) lines.push('- '+k);
        if (info) lines.push(`- **${info.term}**（${info.cn}）：${info.l1}`);
      });
      lines.push('');
    }
    navigator.clipboard?.writeText(lines.join('\n')).then(
      () => onShowToast('已复制 Markdown 词库与金句到剪贴板'),
      () => onShowToast('浏览器未允许访问剪贴板')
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
          <button className="quiet-btn" onClick={()=>setSettingsOpen(true)} aria-label="书房设置"><Settings size={14}/><span>设置</span></button>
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
            词库与金句 ({store.masteredKeys.length + starredQuotes.length + starredCards.length})
          </button>
        </div>

        <div className="lib-stats">
          <span>{domains}</span>
          <span>·</span>
          <span>已掌握 {store.masteredKeys.length} 词</span>
        </div>
      </div>

      <JobQueue historyOpen={historyOpen} closeHistory={() => setHistoryOpen(false)} revision={revision} refresh={onRefresh}/>
      {tab !== 'vault' ? (
        <div className="book-list">
          {filteredBooks.map(book => {
            const pct = store.progressByBook[book.id] || 0;
            const stats = termStatsByBook[book.id];
            const masteredHere = stats.total - stats.remaining;
            return (
              <div className="book-entry" key={book.id}><button className="book-row" onClick={() => onOpenBook(book.id)}>
                <div>
                  <div className="book-row-kicker">
                    <span className={`book-type-dot ${book.docType}`} />
                    <span>{book.docType === 'transcript' ? 'YouTube 长访谈' : '英文书籍 · V2 预览'}</span>
                    <span>·</span>
                    <span>{book.series}</span>
                    <span>·</span>
                    <span>{/^\d{4}-/.test(book.addedAt) ? new Date(book.addedAt).toLocaleDateString('zh-CN') : book.addedAt}</span>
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
              </button><div className="book-actions">
                <button className="briefing-link" onClick={()=>manage(book,false)}>按最新词库重编译</button>
                <button className="briefing-link" onClick={()=>manage(book,true)}>删除书目</button>
              </div></div>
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
          {starredCards.length > 0 && <section><h3 className="aa-label">收藏深读卡片</h3>
            {starredCards.map(({book,ann})=><details key={book.id+'::'+ann.id} className="idx-item"><summary>{ann.term} · {ann.cn}</summary>
              {[ann.l1,ann.l2Mechanism,ann.l2Context,ann.l2Analogy,ann.l2Counter].filter(Boolean).map((text,i)=><p key={i}>{text}</p>)}
              <button className="briefing-link" onClick={()=>onOpenBook(book.id)}>{book.title} ↗</button></details>)}</section>}
        </div>
      )}

      {importOpen && <ImportModal openHistory={() => { setImportOpen(false); setHistoryOpen(true); }} close={()=>setImportOpen(false)} onCreated={()=>setRevision(n=>n+1)}/>}
      {settingsOpen && <SettingsModal close={()=>setSettingsOpen(false)} saved={()=>onShowToast('设置已保存')}/>}
    </div>
  );
};
