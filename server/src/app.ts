import Fastify from 'fastify';
import { ZodError } from 'zod';
import { JsonStore } from './store/json-store.js';
import { libraryRoutes } from './routes/library.js';
import { userRoutes } from './routes/user.js';

import { settingsRoutes } from './routes/settings.js';
import { importRoutes } from './routes/import.js';
import { JobManager } from './compiler/job-manager.js';
import type { AICompilerHost } from './ai/types.js';

export async function createApp(dataDir: string, testHost?: AICompilerHost) {
  const store = new JsonStore(dataDir);
  await store.init();
  const jobs = new JobManager(store, testHost);
  await jobs.init();
  const app = Fastify({ bodyLimit: 10 * 1024 * 1024 });
  // The local settings API configures executable commands. Only accept local browser origins.
  app.addHook('onRequest', async (req, reply) => {
    const local = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
    const origin = req.headers.origin;
    try {
      if (
        !local(new URL('http://' + req.headers.host).hostname) ||
        (origin && (!local(new URL(origin).hostname) || new URL(origin).host !== req.headers.host))
      ) {
        return reply.code(403).send({ error: '请从本机阅读器访问' });
      }
    } catch {
      return reply.code(403).send({ error: '请求来源无效' });
    }
  });
  app.setErrorHandler((error: Error & { statusCode?: number; code?: string }, req, reply) => {
    if (error instanceof ZodError)
      return reply.code(400).send({ error: '请求参数有误', details: error.issues });
    if (error.code === 'ENOENT') return reply.code(404).send({ error: '找不到该资源' });
    const status = error.statusCode || 500;
    if (status >= 500) req.log.error(error);
    return reply.code(status).send({ error: status >= 500 ? '本地数据读写失败' : error.message });
  });
  app.setNotFoundHandler((_, reply) => reply.code(404).send({ error: '接口不存在' }));
  settingsRoutes(app, store);
  importRoutes(app, jobs, store);
  libraryRoutes(app, store);
  userRoutes(app, store);
  return app;
}
