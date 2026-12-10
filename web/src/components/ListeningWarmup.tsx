import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { ArrowLeft, ArrowRight, Play } from 'lucide-react';
import { YouTubeAudioDock } from './YouTubeAudioDock';
import { expressionOffset, needsSentenceAnchors } from '../../../shared/listening';
import { request, submit } from '../api/client';
import type { EbookItem, JobRecord, ListeningEntry, ListeningWarmup, WarmupCategory } from '../types/ebook';
import { Modal } from './Modal';

const categories: [WarmupCategory, string][] = [
  ['stance', '定调、立场与逻辑'],
  ['idiom', '动词短语、习语与隐喻'],
  ['context', '政经、金融与社科']
];

function QuotedSentence({ entry }: { entry: ListeningEntry }) {
  const at = expressionOffset(entry.sentence, entry.expression);
  if (at < 0) return <>{entry.sentence}</>;
  const end = at + entry.expression.length;
  return <>{entry.sentence.slice(0, at)}<strong>{entry.sentence.slice(at, end)}</strong>{entry.sentence.slice(end)}</>;
}

function WarmupContent({ warmup, listen, lastSelection }: {
  warmup: ListeningWarmup;
  listen?: (seconds: number) => void;
  lastSelection?: MutableRefObject<string | undefined>;
}) {
  const [selection, setSelection] = useState(lastSelection?.current);
  const directory = useRef<HTMLElement>(null);
  const groups = categories.map(([key, title]) => ({
    key, title, entries: warmup.entries.filter(entry => entry.category === key)
  })).filter(group => group.entries.length);
  const entries = groups.flatMap(group => group.entries);
  const index = Math.max(0, entries.findIndex(entry => entry.expression === selection));
  const entry = entries[index];
  const time = entry?.sentenceAnchor?.seconds;
  const label = time === undefined ? '' : (entry.sentenceAnchor?.exact ? '听原句' : '听句首字幕片段') + ' · ' +
    Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');

  useEffect(() => {
    const nav = directory.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !active || !nav.clientHeight) return;
    const bounds = nav.getBoundingClientRect();
    const row = active.getBoundingClientRect();
    if (row.top < bounds.top) nav.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) nav.scrollTop += row.bottom - bounds.bottom;
  }, [entry?.expression]);

  function choose(expression: string) {
    setSelection(expression);
    if (lastSelection) lastSelection.current = expression;
  }

  return <div className="warmup-content">
    <p className="warmup-context">{warmup.context.join('')}</p>
    {entry ? <div className="warmup-browser">
      <nav ref={directory} className="warmup-index" aria-label="表达目录">
        {groups.map(group => <section key={group.key}>
          <h3>{group.title}<small>{group.entries.length}</small></h3>
          {group.entries.map(item => <button type="button" key={item.expression} lang="en"
            aria-current={item === entry ? 'true' : undefined} onClick={() => choose(item.expression)}>
            {item.expression}
          </button>)}
        </section>)}
      </nav>
      <div className="warmup-detail">
        <label className="warmup-picker">表达目录
          <select value={entry.expression} onChange={event => choose(event.target.value)}>
            {groups.map(group => <optgroup key={group.key} label={group.title}>
              {group.entries.map(item => <option key={item.expression}>{item.expression}</option>)}
            </optgroup>)}
          </select>
        </label>
        <article className="warmup-entry" key={entry.expression} aria-label={entry.expression}>
          <div className="warmup-entry-meta">
            <span>{groups.find(group => group.key === entry.category)?.title}</span>
            <span>{index + 1} / {entries.length}</span>
          </div>
          <h3 lang="en">{entry.expression}</h3>
          <p className="warmup-pronunciation" lang="en">{entry.pronunciation}</p>
          {time !== undefined && warmup.videoId && (listen ?
            <button className="warmup-listen" onClick={() => listen(time)}><Play size={14}/>{label}</button> :
            <a className="warmup-listen" href={'https://www.youtube.com/watch?v=' + encodeURIComponent(warmup.videoId) + '&t=' + Math.floor(time)} target="_blank" rel="noreferrer"><Play size={14}/>{label} ↗</a>)}
          {entry.uncertain && <small>待回听确认</small>}
          <p>{entry.nuance}</p>
          <blockquote lang="en"><QuotedSentence entry={entry}/></blockquote>
          <p className="warmup-translation">{entry.translation}</p>
          {entry.correction && <details className="warmup-note"><summary>原字幕误识别为：{entry.correction.original}</summary>
            <p>{entry.correction.reason}</p><p lang="en">{entry.originalSentence}</p></details>}
        </article>
        <div className="warmup-paging">
          <button className="chrome-btn" disabled={index === 0} onClick={() => choose(entries[index - 1].expression)}><ArrowLeft size={15}/> 上一条</button>
          <button className="chrome-btn" disabled={index + 1 === entries.length} onClick={() => choose(entries[index + 1].expression)}>下一条 <ArrowRight size={15}/></button>
        </div>
      </div>
    </div> : <p>这段材料中没有筛出适合预习的新表达。</p>}
    {warmup.sourceDigest && <small className="warmup-source">英语原轨 · {warmup.captionSource === 'automatic' ? '自动字幕' : '人工字幕'}</small>}
  </div>;
}

export function JobWarmupPreview({ job, close }: { job: JobRecord; close: () => void }) {
  const [warmup, setWarmup] = useState<ListeningWarmup>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request<ListeningWarmup>('/jobs/' + job.id + '/warmup').then(
      result => { if (active) setWarmup(result); },
      e => { if (active) setError(e.message); }
    );
    return () => { active = false; };
  }, [job.id]);
  return <Modal title="听前热身" className="warmup-dialog" close={close}>
    <p className="warmup-source-title">{job.titleHint}</p>
    {warmup ? <WarmupContent warmup={warmup}/> : <p role="status">{error || '正在读取词表…'}</p>}
  </Modal>;
}

export function ReaderWarmup({ book, refresh, close, locate, lastSelection }: {
  book: EbookItem;
  refresh: () => void;
  close: () => void;
  locate: (blockId: string) => void;
  lastSelection: MutableRefObject<string | undefined>;
}) {
  const [seek, setSeek] = useState<{seconds: number}>();
  const [warmup, setWarmup] = useState<ListeningWarmup>();
  const [jobId, setJobId] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const saved = book.warmup;
  const needsCalibration = !!book.youtubeVideoId && !!saved && (!saved.sourceDigest || saved.videoId !== book.youtubeVideoId || needsSentenceAnchors(saved));
  const result = (needsCalibration ? undefined : saved) ?? warmup;

  useEffect(() => {
    if (result) return;
    let active = true;
    async function load() {
      const latest = (await request<EbookItem>('/books/' + encodeURIComponent(book.id))).warmup;
      if (!active) return;
      if (latest && (!book.youtubeVideoId || (latest.videoId === book.youtubeVideoId && latest.sourceDigest && !needsSentenceAnchors(latest)))) {
        setWarmup(latest);
        refresh();
        return;
      }
      const jobs = await request<JobRecord[]>('/jobs');
      if (!active) return;
      const job = jobs.find(item => item.bookId === book.id && (item.warmupOnly || item.status === 'running' || item.status === 'queued'));
      if (job && (job.status === 'running' || job.status === 'queued')) setJobId(job.id);
      else {
        setError(job?.error || '');
        setBusy(false);
      }
    }
    void load().catch(e => { if (active) { setBusy(false); setError(e.message); } });
    return () => { active = false; };
  }, [book.id, book.youtubeVideoId, result, refresh]);

  useEffect(() => {
    if (!jobId || result) return;
    let active = true;
    const stream = new EventSource('/api/jobs/' + jobId + '/events');
    stream.onmessage = async event => {
      const job = JSON.parse(event.data) as JobRecord;
      if (job.status === 'failed') {
        stream.close();
        setError(job.error || '生成失败');
        setBusy(false);
      } else if (job.status === 'completed') {
        stream.close();
        try {
          const output = await request<ListeningWarmup>('/jobs/' + jobId + '/warmup');
          if (active) { setWarmup(output); refresh(); }
        } catch (e) {
          if (active) { setError((e as Error).message); setBusy(false); }
        }
      }
    };
    return () => { active = false; stream.close(); };
  }, [jobId, result, refresh]);

  const rebuildBody = error.includes('需要用原轨重新编译正文');
  async function generate() {
    setError('');
    setBusy(true);
    try {
      const base = '/books/' + encodeURIComponent(book.id);
      const next = rebuildBody
        ? await submit<{jobId: string}>(base + '/recompile', {refreshYoutube: true})
        : await submit<{jobId: string}>(base + '/warmup');
      setJobId(next.jobId);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return <Modal title="听前热身" close={close} closeLabel="返回正文" className="warmup-dialog">
    <p className="warmup-source-title">{book.title}</p>
    {result ? <WarmupContent warmup={result} lastSelection={lastSelection} listen={book.youtubeVideoId ? seconds => setSeek({seconds}) : undefined}/> :
      <>
        {error && <p role="alert">{error}</p>}
        {busy ? <p role="status">{jobId ? '正在从本期原稿整理词表…' : '正在读取热身记录…'}</p> :
          <button className="quiet-btn" onClick={generate}>{rebuildBody ? '从英语原轨重编本期' : needsCalibration ? '按英语原轨校准热身' : error ? '重新生成听前热身' : '生成听前热身'}</button>}
      </>}
    {seek && book.youtubeVideoId && <YouTubeAudioDock book={book} seek={seek} onClose={() => setSeek(undefined)} jump={locate}/>}
  </Modal>;
}
