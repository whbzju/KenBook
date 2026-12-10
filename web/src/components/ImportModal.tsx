import { useState, type FormEvent } from 'react';
import { submit } from '../api/client';
import { Modal } from './Modal';

export function ImportModal({ close, onCreated, openHistory }: { close: () => void; onCreated: () => void; openHistory: () => void }) {
  const [mode, setMode] = useState<'file' | 'youtube'>('youtube');
  const [url, setUrl] = useState(''),
    [file, setFile] = useState<File>(),
    [title, setTitle] = useState(''),
    [hint, setHint] = useState('');
  const [captionSource, setCaptionSource] = useState('unknown');
  const [docType, setDocType] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const isTranscriptFile = docType === 'transcript' || (!docType && /\.(srt|vtt)$/i.test(file?.name || ''));
  function choose(selected?: File) {
    if (!selected) return;
    if (!/\.(srt|vtt|txt|md)$/i.test(selected.name) || selected.size > 8000000) {
      setError('请选择 8 MB 以内的 SRT、VTT、TXT 或 Markdown 文件');
      return;
    }
    setCaptionSource('unknown');
    setFile(selected);
    setMode('file');
    setError('');
  }
  async function start(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'file' && !file) throw new Error('请先选择文件');
      const body =
        mode === 'youtube'
          ? { url: url.trim(), domainHint: hint.trim() || undefined }
          : {
              filename: file!.name,
              docType: docType || undefined,
              captionSource: isTranscriptFile ? captionSource : undefined,
              content: await file!.text(),
              title: title.trim() || undefined,
              domainHint: hint.trim() || undefined
            };
      await submit('/import/' + mode, body);
      onCreated();
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal close={close} title="导入精读材料">
      <form
        onSubmit={start}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          choose(e.dataTransfer.files[0]);
        }}
      >
        <div className="lib-tabs">
          {(['youtube', 'file'] as const).map((m) => (
            <button
              type="button"
              key={m}
              className={'lib-tab ' + (m === mode ? 'active' : '')}
              onClick={() => setMode(m)}
            >
              {m === 'youtube' ? 'YouTube 链接' : '本地文件'}
            </button>
          ))}
        </div>
        {mode === 'youtube' ? (
          <label>
            视频链接
            <input
              className="modal-input"
              type="url"
              placeholder="https://www.youtube.com/watch?v=…"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
        ) : (
          <>
            <label className="drop-zone">
              {file?.name || '选择或拖入字幕 / 文本文件'}
              <input type="file" accept=".srt,.vtt,.txt,.md" onChange={(e) => choose(e.target.files?.[0])} />
              <small>SRT · VTT · TXT · Markdown</small>
            </label>
            <label>
              材料类型
              <select className="modal-input" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="">按文件格式识别</option>
                <option value="transcript">访谈或讲座转录</option>
                <option value="book">书籍正文</option>
              </select>
            </label>
            {isTranscriptFile && <label>
              字幕来源
              <select className="modal-input" value={captionSource} onChange={e => setCaptionSource(e.target.value)}>
                <option value="unknown">不确定</option>
                <option value="automatic">自动转写</option>
                <option value="manual">人工字幕</option>
              </select>
            </label>}
            <label>
              书名（可选）
              <input
                className="modal-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={file?.name}
              />
            </label>
          </>
        )}
        <label>
          注释侧重（可选）
          <input
            className="modal-input"
            placeholder="例如：重点解释宏观经济术语"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="briefing-link" style={{ marginRight: 'auto' }} onClick={openHistory}>导入记录</button>
          <button className="quiet-btn primary" disabled={busy}>
            {busy ? '正在提交…' : '开始编译'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
