import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { patchPrefs, setMembership } from '../../../shared/reading.js';
import type { JsonStore } from '../store/json-store.js';
import { bookId } from './library.js';

const label = z.string().trim().min(1).max(256);
const prefsPatch = z
  .strictObject({
    theme: z.enum(['paper', 'eink', 'night']),
    font: z.enum(['serif', 'sans']),
    size: z.enum(['sm', 'md', 'lg']),
    pureMode: z.boolean(),
    translationMode: z.enum(['hidden', 'bilingual']),
    layers: z
      .strictObject({ term: z.boolean(), vocab: z.boolean(), entity: z.boolean(), note: z.boolean() })
      .partial()
  })
  .partial();
const profilePatch = z
  .strictObject({
    englishLevel: label,
    familiarDomains: z.array(label),
    learningDomains: z.array(label),
    annotationPreferences: z
      .strictObject({
        termDensity: label,
        vocabDensity: label,
        useFamiliarAnalogies: z.boolean(),
        strictAttributionSeparation: z.boolean()
      })
      .partial()
  })
  .partial();

export function userRoutes(app: FastifyInstance, store: JsonStore) {
  app.get('/api/user', async () => {
    const [profile, state] = await Promise.all([store.readUser('profile'), store.readUser('state')]);
    return { profile, state };
  });
  app.put('/api/user/profile', (req) => {
    const patch = profilePatch.parse(req.body);
    return store.updateUser('profile', (prev) => ({
      ...prev,
      ...patch,
      annotationPreferences: { ...prev.annotationPreferences, ...patch.annotationPreferences }
    }));
  });
  app.patch('/api/user/mastered', (req) => {
    const { conceptKey, mastered } = z
      .strictObject({ conceptKey: label, mastered: z.boolean() })
      .parse(req.body);
    return store.updateUser('profile', (prev) => ({
      ...prev,
      masteredKeys: setMembership(prev.masteredKeys, conceptKey, mastered)
    }));
  });
  app.patch('/api/user/starred', (req) => {
    const { starKey, starred } = z.strictObject({ starKey: label, starred: z.boolean() }).parse(req.body);
    return store.updateUser('state', (prev) => ({
      ...prev,
      starredItems: setMembership(prev.starredItems, starKey, starred)
    }));
  });
  app.patch('/api/user/progress', (req) => {
    const patch = z
      .strictObject({
        bookId,
        progress: z.number().min(0).max(100).optional(),
        lastBlockId: label.optional(),
        readAt: z.iso.datetime().optional()
      })
      .refine(patch => patch.progress !== undefined || patch.readAt !== undefined)
      .parse(req.body);
    return store.updateUser('state', (prev) => ({
      ...prev,
      progressByBook: patch.progress === undefined ? prev.progressByBook : { ...prev.progressByBook, [patch.bookId]: patch.progress },
      lastReadAtByBook: patch.readAt
        ? { ...prev.lastReadAtByBook, [patch.bookId]: patch.readAt }
        : prev.lastReadAtByBook,
      lastBlockByBook: patch.lastBlockId
        ? { ...prev.lastBlockByBook, [patch.bookId]: patch.lastBlockId }
        : prev.lastBlockByBook
    }));
  });
  app.patch('/api/user/prefs', (req) => {
    const patch = prefsPatch.parse(req.body);
    return store.updateUser('state', (prev) => ({ ...prev, prefs: patchPrefs(prev.prefs, patch) }));
  });
}
