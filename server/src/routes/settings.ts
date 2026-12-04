import type { FastifyInstance } from 'fastify';
import { createHost, hostSchema } from '../ai/factory.js';
import type { JsonStore } from '../store/json-store.js';

export function settingsRoutes(app: FastifyInstance, store: JsonStore) {
  app.get('/api/settings/ai', () => store.readUser('settings'));
  app.put('/api/settings/ai', (req) => {
    const config = hostSchema.parse(req.body);
    return store.updateUser('settings', () => config);
  });
  app.post('/api/settings/ai/test', async (req) => {
    const config = req.body ? hostSchema.parse(req.body) : await store.readUser('settings');
    const start = Date.now();
    return { ...(await createHost(config).healthCheck()), latencyMs: Date.now() - start };
  });
}
