import { useEffect, useState } from 'react';
import { expressionOffset } from '../../../shared/listening';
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

function WarmupContent({ warmup, listen }: { warmup: ListeningWarmup; listen?: (seconds: number) => void }) {
  return <div className="warmup-content">
    {warmup.sourceDigest && <small>英语原轨 · {warmup.captionSource === 'automatic' ? '自动字幕' : '人工字幕'}</small>}
    <p className="warmup-context">{warmup.context.join('')}</p>
    {categories.map(([key, title]) => {
      const entries = warmup.entries.filter(item => item.category === key);
      if (!entries.length) return null;
      return <section className="warmup-group" key={key} aria-label={title}>
        <h3>{title}<small>{entries.length} 条</small></h3>
        {entries.map(entry => {
          const time = entry.seconds;
          // Give the ear a short lead-in so a seek does not clip the first syllable.
          const playbackTime = time !== undefined && entry.anchorKind === 'word' ? Math.max(0, time - 0.45) : time;
          const label = time === undefined ? '' : (entry.anchorKind === 'word' ? '听表达' : entry.anchorKind === 'cue' ? '听字幕片段' : entry.sentenceStart ? '听原句' : '听本段') + ' · ' +
            Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');
          return <article className="warmup-entry" key={entry.expression}>
            <h4><span lang="en">{entry.expression}</span><small lang="en">{entry.pronunciation}</small></h4>
            {entry.correction && <details className="warmup-note"><summary>原字幕误识别为：{entry.correction.original}</summary>
              <p>{entry.correction.reason}</p><p lang="en">{entry.originalSentence}</p></details>}
            {entry.uncertain && <small>待回听确认</small>}
            <p>{entry.nuance}</p>
            <blockquote lang="en"><QuotedSentence entry={entry}/></blockquote>
            <p className="warmup-translation">{entry.translation}</p>
            {playbackTime !== undefined && warmup.videoId && (listen ?
              <button className="briefing-link" onClick={() => listen(playbackTime)}>{label}</button> :
              <a className="briefing-link" href={'https://www.youtube.com/watch?v=' + encodeURIComponent(warmup.videoId) + '&t=' + Math.floor(playbackTime)} target="_blank" rel="noreferrer">{label} ↗</a>)}
          </article>;
        })}
      </section>;
    })}
    {!warmup.entries.length && <p>这段材料中没有筛出适合预习的新表达。</p>}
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
  return <Modal title="听前热身" close={close}>
    <p className="warmup-source-title">{job.titleHint}</p>
    {warmup ? <WarmupContent warmup={warmup}/> : <p role="status">{error || '正在读取词表…'}</p>}
  </Modal>;
}

export function ReaderWarmup({ book, listen, refresh }: { book: EbookItem; listen: (seconds: number) => void; refresh: () => void }) {
  const [warmup, setWarmup] = useState<ListeningWarmup>();
  const [jobId, setJobId] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const saved = book.warmup;
  const needsCalibration = !!book.youtubeVideoId && !!saved && (!saved.sourceDigest || saved.videoId !== book.youtubeVideoId);
  const result = (needsCalibration ? undefined : saved) ?? warmup;

  useEffect(() => {
    if (result) return;
    let active = true;
    async function load() {
      const latest = (await request<EbookItem>('/books/' + encodeURIComponent(book.id))).warmup;
      if (!active) return;
      if (latest && (!book.youtubeVideoId || (latest.videoId === book.youtubeVideoId && latest.sourceDigest))) {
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
  return <section className="reader-warmup" aria-label="听前热身">
    {result ? <WarmupContent warmup={result} listen={book.youtubeVideoId ? listen : undefined}/> :
      <>
        {error && <p role="alert">{error}</p>}
        {busy ? <p role="status">{jobId ? '正在从本期原稿整理词表…' : '正在读取热身记录…'}</p> :
          <button className="quiet-btn" onClick={generate}>{rebuildBody ? '从英语原轨重编本期' : needsCalibration ? '按英语原轨校准热身' : error ? '重新生成听前热身' : '生成听前热身'}</button>}
      </>}
  </section>;
}
