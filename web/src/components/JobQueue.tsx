import { JobWarmupPreview } from './ListeningWarmup';
import { useCallback, useEffect, useState } from 'react';
import { Modal } from './Modal';
import { request, submit } from '../api/client';
import type { JobRecord } from '../types/ebook';

const labels: Record<JobRecord['stage'], string> = {
  queued: '等待编译',
  warming: '准备听前热身',
  ingesting: '提取字幕',
  outlining: '构建大纲',
  compiling: '编译术语与译文',
  validating: '质检入库',
  repairing: '修复报错',
  completed: '已入库',
  failed: '编译失败'
};
function JobRow({ job, update, refresh, preview }: {
  preview: (job: JobRecord) => void; job: JobRecord; update: (job: JobRecord) => void; refresh: () => void;
}) {
  const [error, setError] = useState('');
  const terminal = job.status === 'completed' || job.status === 'failed';
  useEffect(() => {
    if (terminal) return;
    const stream = new EventSource('/api/jobs/' + job.id + '/events');
    stream.onmessage = (e) => {
      const next = JSON.parse(e.data) as JobRecord;
      update(next);
      if (next.status === 'completed' || next.status === 'failed') {
        stream.close();
        if (next.status === 'completed') refresh();
      }
    };
    return () => stream.close();
  }, [job.id, terminal, refresh, update]);
  async function retry() {
    try {
      await submit('/jobs/' + job.id + '/retry');
      update({ ...job, status: 'queued', stage: 'queued', progressPct: 0, error: undefined });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="job-row">
      <div>
        <strong>{job.titleHint}</strong>
        <span>
          {job.warmupOnly && terminal ? (job.status === 'completed' ? '热身已就绪' : '热身生成失败') : labels[job.stage]}{terminal ? '' : ' · ' + job.progressPct + '%'}
        </span>
      </div>
      {job.status !== 'completed' && <progress value={job.progressPct} max={100} />}
      {job.warmupReady && <button className="briefing-link" onClick={() => preview(job)}>查看听前热身</button>}
      {job.error && <p role="alert">{job.error}</p>}
      {error && <p role="alert">{error}</p>}
      {job.status === 'failed' && (
        <>
          <details>
            <summary>查看日志</summary>
            <pre>{job.logs.join('\n')}</pre>
          </details>
          <button className="quiet-btn" onClick={retry}>
            重试
          </button>
        </>
      )}
    </div>
  );
}
export function JobQueue({ revision, refresh, historyOpen, closeHistory }: {
  revision: number; refresh: () => void; historyOpen: boolean; closeHistory: () => void;
}) {
  const [preview, setPreview] = useState<JobRecord>();
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const update = useCallback((next: JobRecord) => {
    setJobs(previous => previous.map(job => job.id === next.id ? next : job));
  }, []);
  useEffect(() => {
    let active = true;
    async function load(afterSubmission = false) {
      try {
        const rows = await request<JobRecord[]>('/jobs');
        if (active) {
          setJobs(rows);
          // A short import can finish before its first event stream is attached.
          if (afterSubmission) refresh();
        }
      } catch {
        /* Offline reader. */
      }
    }
    void load(revision > 0);
    const onFocus = () => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [revision, refresh]);
  const rows = (items: JobRecord[]) => items.map(job =>
    <JobRow key={job.id} job={job} preview={setPreview} update={update} refresh={refresh} />
  );
  const pending = jobs.filter(job => job.status !== 'completed');
  return <>
    {historyOpen ? <Modal title="导入记录" close={closeHistory}>
      {jobs.length ? rows(jobs) : <p className="margin-body">暂无导入记录</p>}
    </Modal> : pending.length > 0 && <section aria-label="编译任务">{rows(pending)}</section>}
    {preview && <JobWarmupPreview key={preview.id} job={preview} close={() => setPreview(undefined)}/>}
  </>;
}
