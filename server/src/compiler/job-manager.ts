import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { AIHostConfig, JobRecord } from '../../../shared/types.js';
import { LIBRARY_BOOKS } from '../../../shared/library.js';
import { createHost } from '../ai/factory.js';
import type { AICompilerHost } from '../ai/types.js';
import { parseFile, type FileInput, type RawSource } from '../ingest/subtitle-parser.js';
import { ingestYoutube } from '../ingest/youtube.js';
import { atomicWrite, readJson, type JsonStore } from '../store/json-store.js';
import { compile } from './pipeline.js';
import { stripMarks } from './validator.js';

export type SourceRequest =
  | { type: 'file'; file: FileInput }
  | { type: 'youtube'; url: string; domainHint?: string; hostOverride?: AIHostConfig }
  | { type: 'recompile'; bookId: string };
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
    await atomicWrite(this.file(id), job);
    this.records.set(id, job);
    this.enqueue(id);
    return id;
  }
  async retry(id: string) {
    if (this.get(id).status !== 'failed') throw fail('只有失败的任务可重试', 409);
    await this.update(id, { status: 'queued', stage: 'queued', error: undefined }, '重试任务');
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
    try {
      return await readJson(cache);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    let raw: RawSource;
    if (source.type === 'file') raw = parseFile(source.file);
    else if (source.type === 'youtube')
      raw = { ...(await ingestYoutube(source.url)), domainHint: source.domainHint };
    else {
      const book = await this.store.book(source.bookId);
      try {
        raw = await readJson(join(this.store.root, 'library', book.id, 'raw-source.json'));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || !LIBRARY_BOOKS.some((b) => b.id === book.id))
          throw e;
        raw = {
          title: book.title,
          channel: book.series,
          authors: book.authors,
          docType: book.docType,
          durationSec: book.totalSeconds,
          videoId: book.youtubeVideoId,
          segments: book.chapters.flatMap((c) =>
            c.blocks.map((b) => ({
              text: b.paragraphs.map(stripMarks).join(' '),
              startSec: b.seconds,
              speaker: b.speaker
            }))
          )
        };
      }
    }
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
    const bookId = source.type === 'recompile' ? source.bookId : 'book-' + id;
    const book = await compile(
      raw,
      await this.store.readUser('profile'),
      host,
      this.file(id, 'attempt-' + randomUUID()),
      bookId,
      (stage, progressPct, message) => this.update(id, { stage, progressPct, titleHint: raw.title }, message)
    );
    const library = join(this.store.root, 'library', bookId);
    if (source.type === 'recompile') {
      await this.store.replaceBook(book, raw);
    } else {
      const staging = await mkdtemp(this.file(id, 'publish-'));
      try {
        await atomicWrite(join(staging, 'raw-source.json'), raw);
        await atomicWrite(join(staging, 'book.json'), book);
        await rename(staging, library);
      } catch (e) {
        // A crash after rename but before recording completion leaves a complete book.
        if (!['ENOTEMPTY', 'EEXIST'].includes((e as NodeJS.ErrnoException).code || '')) throw e;
        await this.store.book(bookId);
      } finally {
        await rm(staging, { force: true, recursive: true });
      }
    }
    await this.update(
      id,
      { status: 'completed', stage: 'completed', progressPct: 100, bookId },
      '精读本已入库'
    );
  }
}
