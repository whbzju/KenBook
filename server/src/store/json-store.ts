import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { LIBRARY_BOOKS } from '../../../shared/library.js';
import { defaultProfile, defaultState } from '../../../shared/reading.js';
import type {
  AIHostConfig,
  BookSummary,
  EbookItem,
  UserProfile,
  UserReadingState
} from '../../../shared/types.js';

export async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8'));
}

export async function atomicWrite(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function initialize(path: string, value: unknown) {
  try {
    await readJson(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    await atomicWrite(path, value);
  }
}

interface UserFiles {
  profile: UserProfile;
  state: UserReadingState;
  settings: AIHostConfig;
}

export class JsonStore {
  private writes: Promise<void> = Promise.resolve();
  constructor(readonly root: string) {}

  async init() {
    await Promise.all([
      initialize(this.userPath('profile'), defaultProfile),
      initialize(this.userPath('settings'), { kind: 'codex-cli' }),
      initialize(this.userPath('state'), defaultState),
      mkdir(join(this.root, 'library'), { recursive: true }),
      mkdir(join(this.root, 'jobs'), { recursive: true })
    ]);
    const marker = join(this.root, 'library', '.seed.json');
    // Record the seed selection before writing books so an interrupted first run can resume.
    const existing = await readdir(join(this.root, 'library'), { withFileTypes: true });
    await initialize(marker, { pending: !existing.some((entry) => entry.isDirectory()) });
    if ((await readJson<{ pending: boolean }>(marker)).pending) {
      for (const [index, book] of LIBRARY_BOOKS.entries()) {
        const addedAt = new Date(Date.now() - [0, 1, 3][index] * 86400000).toISOString();
        await initialize(this.bookPath(book.id), { ...book, addedAt });
      }
      await atomicWrite(marker, { pending: false });
    }
  }

  private userPath(name: keyof UserFiles) {
    return join(this.root, 'user', name + '.json');
  }
  private bookPath(id: string) {
    return join(this.root, 'library', id, 'book.json');
  }

  readUser<K extends keyof UserFiles>(name: K) {
    return readJson<UserFiles[K]>(this.userPath(name));
  }

  updateUser<K extends keyof UserFiles>(name: K, change: (current: UserFiles[K]) => UserFiles[K]) {
    const update = this.writes.then(async () => {
      const next = change(await this.readUser(name));
      await atomicWrite(this.userPath(name), next);
      return next;
    });
    this.writes = update.then(
      () => {},
      () => {}
    );
    return update;
  }

  book(id: string) {
    return readJson<EbookItem>(this.bookPath(id));
  }

  private bookWrites: Promise<void> = Promise.resolve();
  private mutateBook(write: () => Promise<void>) {
    const pending = this.bookWrites.then(write);
    this.bookWrites = pending.catch(() => {});
    return pending;
  }
  deleteBook(id: string) {
    return this.mutateBook(() => rm(dirname(this.bookPath(id)), { recursive: true }));
  }
  replaceBook(book: EbookItem, raw: unknown) {
    return this.mutateBook(async () => {
      await this.book(book.id);
      await atomicWrite(join(dirname(this.bookPath(book.id)), 'raw-source.json'), raw);
      await atomicWrite(this.bookPath(book.id), book);
    });
  }

  async library(): Promise<BookSummary[]> {
    const entries = await readdir(join(this.root, 'library'), { withFileTypes: true });
    const { masteredKeys } = await this.readUser('profile');
    const summaries = await Promise.all(
      entries
        .filter((e) => e.isDirectory())
        .map(async (entry) => {
          const {
            id,
            docType,
            title,
            subtitleZh,
            series,
            authors,
            durationOrLength,
            readingTime,
            addedAt,
            tags,
            annotations
          } = await this.book(entry.name);
          const terms = Object.values(annotations).filter((a) => a.type === 'term');
          return {
            id,
            docType,
            title,
            subtitleZh,
            series,
            authors,
            durationOrLength,
            readingTime,
            addedAt,
            tags,
            totalTerms: terms.length,
            remainingTerms: terms.filter((a) => !masteredKeys.includes(a.conceptKey || a.id)).length
          };
        })
    );
    return summaries.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }
}
