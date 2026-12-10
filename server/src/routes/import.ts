import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { JobManager } from '../compiler/job-manager.js';
import { hostSchema } from '../ai/factory.js';
import { youtubeId } from '../ingest/youtube.js';
import { bookId } from './library.js';
import type { JobRecord } from '../../../shared/types.js';
import type { JsonStore } from '../store/json-store.js';

const jobParams = z.object({ id: z.uuid() });
const text = z.string().trim().min(1).max(500).optional();
export function importRoutes(app: FastifyInstance, jobs: JobManager, store: JsonStore) {
  app.post('/api/import/file', async (req, reply) => {
    const file = z
      .strictObject({
        filename: z
          .string()
          .max(300)
          .regex(/\.(vtt|srt|txt|md)$/i),
        content: z.string().min(1).max(8000000),
        docType: z.enum(['book', 'transcript']).optional(),
        captionSource: z.enum(['manual', 'automatic', 'unknown']).optional(),
        title: text,
        series: text,
        authors: text,
        domainHint: text
      })
      .parse(req.body);
    return reply
      .code(202)
      .send({ jobId: await jobs.create({ type: 'file', file }, file.title || file.filename) });
  });
  app.post('/api/import/youtube', async (req, reply) => {
    const input = z
      .strictObject({
        url: z.url().refine((s) => {
          try {
            return !!youtubeId(s);
          } catch {
            return false;
          }
        }, '请输入 YouTube 视频链接'),
        domainHint: text,
        hostOverride: hostSchema.optional()
      })
      .parse(req.body);
    return reply.code(202).send({ jobId: await jobs.create({ type: 'youtube', ...input }, input.url) });
  });
  app.post('/api/books/:id/recompile', async (req, reply) => {
    const { id } = z.object({ id: bookId }).parse(req.params);
    const book = await store.book(id);
    const options = z.strictObject({ refreshYoutube: z.boolean().optional() }).parse(req.body ?? {});
    if (options.refreshYoutube && !book.youtubeVideoId) return reply.code(400).send({ error: '这本书没有 YouTube 视频来源' });
    return reply.code(202).send({ jobId: await jobs.create({ type: 'recompile', bookId: id, ...options }, book.title) });
  });
  app.post('/api/books/:id/warmup', async (req, reply) => {
    const { id } = z.object({ id: bookId }).parse(req.params);
    const book = await store.book(id);
    if (book.docType !== 'transcript') return reply.code(400).send({ error: '听前热身仅适用于播客转录' });
    return reply.code(202).send({ jobId: await jobs.startWarmup(id, book.title) });
  });
  app.get('/api/jobs/:id/warmup', req => jobs.warmup(jobParams.parse(req.params).id));
  app.get('/api/jobs', () => jobs.list());
  app.get('/api/jobs/:id', (req) => jobs.get(jobParams.parse(req.params).id));
  app.post('/api/jobs/:id/retry', async (req, reply) =>
    reply.code(202).send({ jobId: await jobs.retry(jobParams.parse(req.params).id) })
  );
  app.get('/api/jobs/:id/events', (req, reply) => {
    const { id } = jobParams.parse(req.params);
    const record = jobs.get(id);
    reply.hijack();
    const stream = reply.raw;
    stream.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    const send = (job: JobRecord) => {
      stream.write('data: ' + JSON.stringify(job) + '\n\n');
      if (job.stage === 'completed' || job.stage === 'failed') stream.end();
    };
    const heartbeat = setInterval(() => stream.write(': heartbeat\n\n'), 15000);
    jobs.events.on(id, send);
    stream.once('close', () => {
      clearInterval(heartbeat);
      jobs.events.off(id, send);
    });
    send(record);
  });
}
