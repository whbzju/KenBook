import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AIHostConfig, JobRecord, ListeningWarmup } from '../../../shared/types.js';
import { LIBRARY_BOOKS } from '../../../shared/library.js';
import { createHost } from '../ai/factory.js';
import type { AICompilerHost } from '../ai/types.js';
import { parseFile, type FileInput, type RawSource } from '../ingest/subtitle-parser.js';
import { hasNativeCaptions, ingestYoutube, youtubeId } from '../ingest/youtube.js';
import { atomicWrite, readJson, type JsonStore } from '../store/json-store.js';
import { captionDigest, generateWarmup, matchBookQuotes, reanchorWarmup } from './warmup.js';
import { needsSentenceAnchors } from '../../../shared/listening.js';
import { compile } from './pipeline.js';
import { stripMarks } from './validator.js';

export type SourceRequest =
  | { type: 'file'; file: FileInput }
  | { type: 'youtube'; url: string; domainHint?: string; hostOverride?: AIHostConfig }
  | { type: 'recompile'; bookId: string; refreshYoutube?: boolean }
  | { type: 'warmup'; bookId: string };
const fail = (message: string, statusCode: number) => Object.assign(new Error(message), { statusCode });

export class JobManager {
  readonly events = new EventEmitter();
  private records = new Map<string, JobRecord>();
  private queue: Promise<void> = Promise.resolve();
  constructor(
    private store: JsonStore,
    private injectedHost?: AICompilerHost
  ) {}
  private file(id: string, name?: string) {
    return name ? join(this.store.root, 'jobs', id, name) : join(this.store.root, 'jobs', id + '.json');
  }
  async init() {
    for (const entry of await readdir(join(this.store.root, 'jobs'))) {
      if (!entry.endsWith('.json')) continue;
      const record = await readJson<JobRecord>(join(this.store.root, 'jobs', entry));
      this.records.set(record.id, record);
      if (['running', 'queued'].includes(record.status))
        await this.update(record.id, {
          status: 'failed',
          stage: 'failed',
          error: '服务重启中断了任务，可点击重试'
        });
    }
  }
  get(id: string) {
    const record = this.records.get(id);
    if (!record) throw fail('找不到该任务', 404);
    return record;
  }
  list() {
    return [...this.records.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  private async update(id: string, patch: Partial<JobRecord>, message?: string) {
    const current = this.get(id);
    const next = {
      ...current,
      ...patch,
      progressPct: patch.stage === 'queued' ? 0 : Math.max(current.progressPct, patch.progressPct ?? 0),
      updatedAt: new Date().toISOString(),
      logs: message ? [...current.logs, message].slice(-160) : current.logs
    };
    this.records.set(id, next);
    // Persist updates in emission order, including progress from parallel chapter workers.
    const write = this.statusWrites.then(async () => {
      await atomicWrite(this.file(id), next);
      this.events.emit(id, next);
    });
    this.statusWrites = write.catch(() => {});
    await write;
  }
  private statusWrites: Promise<void> = Promise.resolve();
  private startingWarmups = new Map<string, Promise<string>>();
  startWarmup(bookId: string, title: string) {
    const active = this.list().find(job =>
      job.warmupOnly && job.bookId === bookId && (job.status === 'queued' || job.status === 'running')
    );
    if (active) return Promise.resolve(active.id);
    const pending = this.startingWarmups.get(bookId);
    if (pending) return pending;
    const job = this.create({ type: 'warmup', bookId }, title)
      .finally(() => this.startingWarmups.delete(bookId));
    this.startingWarmups.set(bookId, job);
    return job;
  }

  async warmup(id: string) {
    const job = this.get(id);
    if (!job.warmupReady) throw fail('热身词表尚未就绪', 404);
    const result = job.status === 'completed' && job.bookId
      ? (await this.store.book(job.bookId)).warmup
      : await readJson<ListeningWarmup>(this.file(id, 'warmup.json'));
    if (!result || (result.videoId && !result.sourceDigest) || needsSentenceAnchors(result)) throw fail('请在阅读页校准这期英语原轨', 409);
    return result;
  }
  async create(source: SourceRequest, title: string) {
    const id = randomUUID(),
      now = new Date().toISOString();
    await atomicWrite(this.file(id, 'request.json'), source);
    const job: JobRecord = {
      id,
      status: 'queued',
      stage: 'queued',
      progressPct: 0,
      titleHint: title,
      logs: [],
      createdAt: now,
      updatedAt: now
    };
    if (source.type === 'warmup' || source.type === 'recompile') job.bookId = source.bookId;
    if (source.type === 'warmup') job.warmupOnly = true;
    await atomicWrite(this.file(id), job);
    this.records.set(id, job);
    this.enqueue(id);
    return id;
  }
  async retry(id: string) {
    if (this.get(id).status !== 'failed') throw fail('只有失败的任务可重试', 409);
    await this.update(id, { status: 'queued', stage: 'queued', error: undefined, warmupReady: false }, '重试任务');
    this.enqueue(id);
    return id;
  }
  private enqueue(id: string) {
    this.queue = this.queue
      .then(() => this.execute(id))
      .catch(async (e) => {
        const message = e instanceof Error ? e.message : '编译失败';
        await this.update(id, { status: 'failed', stage: 'failed', error: message }, message);
      });
  }
  private async raw(id: string, source: SourceRequest): Promise<RawSource> {
    const cache = this.file(id, 'raw-source.json');
    const existing = source.type === 'recompile' || source.type === 'warmup'
      ? await this.store.book(source.bookId) : undefined;
    const videoId = source.type === 'youtube' ? youtubeId(source.url) : existing?.youtubeVideoId;
    try {
      const cached = await readJson<RawSource>(cache);
      if (!videoId || hasNativeCaptions(cached, videoId)) return cached;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    let raw: RawSource;
    if (source.type === 'file') {
      raw = parseFile(source.file);
    } else if (source.type === 'youtube') {
      raw = { ...await ingestYoutube(source.url), domainHint: source.domainHint };
    } else {
      const book = existing!;
      const refresh = source.type === 'recompile' && source.refreshYoutube;
      if (refresh && !videoId) throw fail('这本书没有 YouTube 视频来源', 400);
      let saved: RawSource | undefined;
      if (!refresh) {
        try {
          saved = await this.store.rawSource(book.id);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
          if (!videoId && source.type !== 'warmup' && !LIBRARY_BOOKS.some(b => b.id === book.id)) throw e;
        }
      }
      if (videoId && (!saved || !hasNativeCaptions(saved, videoId))) {
        raw = { ...await ingestYoutube('https://www.youtube.com/watch?v=' + videoId), domainHint: saved?.domainHint };
      } else {
        raw = saved ?? {
          title: book.title, channel: book.series, authors: book.authors, docType: book.docType,
          durationSec: book.totalSeconds,
          segments: book.chapters.flatMap(c => c.blocks.map(b => ({
            text: b.paragraphs.map(stripMarks).join(' '), startSec: b.seconds, speaker: b.speaker
          })))
        };
      }
    }
    if (videoId && !hasNativeCaptions(raw, videoId)) throw new Error('无法确认原视频英语字幕及时间轴');
    await atomicWrite(cache, raw);
    return raw;
  }
  private async execute(id: string) {
    await this.update(id, { status: 'running', stage: 'ingesting', progressPct: 5 }, '提取原文与时间戳');
    const source = await readJson<SourceRequest>(this.file(id, 'request.json'));
    const raw = await this.raw(id, source);
    const config =
      (source.type === 'youtube' && source.hostOverride) || (await this.store.readUser('settings'));
    const host = this.injectedHost || createHost(config);
    const bookId = source.type === 'recompile' || source.type === 'warmup' ? source.bookId : 'book-' + id;
    const profile = await this.store.readUser('profile');
    let warmup: ListeningWarmup | undefined;
    if (raw.docType === 'transcript') {
      try {
        await this.update(id, { stage: 'warming', progressPct: 10, titleHint: raw.title }, '准备听前词表');
        const previous = await readJson<ListeningWarmup>(this.file(id, 'warmup.json')).catch(error => {
          if (error.code !== 'ENOENT') throw error;
          return undefined;
        });
        const existing = source.type === 'warmup' ? await this.store.book(bookId) : undefined;
        if (previous && !previous.videoId && !raw.videoId) {
          warmup = previous;
        } else if (previous && raw.videoId && previous.sourceDigest === captionDigest(raw)) {
          warmup = reanchorWarmup(previous, raw, profile);
        } else if (raw.videoId && existing?.warmup && (!existing.warmup.sourceDigest || needsSentenceAnchors(existing.warmup))) {
          warmup = reanchorWarmup(existing.warmup, raw, profile);
        }
        warmup ??= await generateWarmup(raw, profile, host, this.file(id, 'attempt-' + randomUUID()));
        if (existing && raw.videoId) warmup = matchBookQuotes(warmup, existing);
        await atomicWrite(this.file(id, 'warmup.json'), warmup);
        await this.update(id, { warmupReady: true }, '听前热身已就绪');
      } catch (e) {
        if (source.type === 'warmup' || (source.type === 'recompile' && source.refreshYoutube)) throw e;
        await this.update(id, {}, '热身词表暂未生成，可在阅读页单独补生成：' + (e as Error).message);
      }
    }
    if (source.type === 'warmup') {
      if (!warmup) throw new Error('听前热身仅适用于播客转录');
      // The verified track belongs to this job. Only full compilation publishes a new book source.
      await this.store.saveWarmup(bookId, warmup);
      await this.update(id, { status: 'completed', stage: 'completed', progressPct: 100 }, '听前热身已保存');
      return;
    }
    const book = await compile(
      raw,
      profile,
      host,
      this.file(id, 'attempt-' + randomUUID()),
      bookId,
      (stage, progressPct, message) => this.update(id, { stage, progressPct, titleHint: raw.title }, message),
      this.file(id, raw.videoId ? 'checkpoints-' + captionDigest(raw) : 'checkpoints')
    );
    if (warmup) book.warmup = raw.videoId ? matchBookQuotes(warmup, book) : warmup;
    else if (source.type === 'recompile') {
      const previous = (await this.store.book(bookId)).warmup;
      if (!raw.videoId) book.warmup = previous;
      else if (previous?.sourceDigest === captionDigest(raw)) book.warmup = matchBookQuotes(previous, book);
    }
    if (source.type === 'recompile') book.addedAt = (await this.store.book(bookId)).addedAt;
    await this.store.publishBook(book, raw, source.type === 'recompile' ? 'replace' : 'create');
    await this.update(
      id,
      { status: 'completed', stage: 'completed', progressPct: 100, bookId },
      '精读本已入库'
    );
  }
}
