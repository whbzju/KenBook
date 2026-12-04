import { useEffect, useState } from 'react';
import { request, submit } from '../api/client';
import type { JobRecord } from '../types/ebook';

const labels: Record<JobRecord['stage'], string> = {
  queued: '等待编译',
  ingesting: '提取字幕',
  outlining: '构建大纲',
  compiling: '编译术语与译文',
  validating: '质检入库',
  repairing: '修复报错',
  completed: '已入库',
  failed: '编译失败'
};
function JobRow({ initial, refresh }: { initial: JobRecord; refresh: () => void }) {
  const [job, setJob] = useState(initial),
    [error, setError] = useState('');
  const terminal = job.status === 'completed' || job.status === 'failed';
  useEffect(() => {
    setJob(initial);
  }, [initial]);
  useEffect(() => {
    if (terminal) return;
    const stream = new EventSource('/api/jobs/' + job.id + '/events');
    stream.onmessage = (e) => {
      const next = JSON.parse(e.data) as JobRecord;
      setJob(next);
      if (next.status === 'completed' || next.status === 'failed') {
        stream.close();
        if (next.status === 'completed') refresh();
      }
    };
    return () => stream.close();
  }, [job.id, terminal, refresh]);
  async function retry() {
    try {
      await submit('/jobs/' + job.id + '/retry');
      setJob({ ...job, status: 'queued', stage: 'queued', progressPct: 0, error: undefined });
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
          {labels[job.stage]} · {job.progressPct}%
        </span>
      </div>
      {job.status !== 'completed' && <progress value={job.progressPct} max={100} />}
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
export function JobQueue({ revision, refresh }: { revision: number; refresh: () => void }) {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const rows = await request<JobRecord[]>('/jobs');
        if (active) {
          setJobs(rows);
          refresh();
        }
      } catch {
        /* Offline reader. */
      }
    }
    void load();
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.removeEventListener('focus', load);
    };
  }, [revision, refresh]);
  return (
    <section aria-label="编译任务">
      {jobs
        .filter((job, i) => i < 3 || job.status !== 'completed')
        .map((j) => (
          <JobRow key={j.id} initial={j} refresh={refresh} />
        ))}
    </section>
  );
}
