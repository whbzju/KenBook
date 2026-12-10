import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { RawSource } from '../ingest/subtitle-parser.js';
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

  private async currentDir(id: string) {
    const base = dirname(this.bookPath(id));
    try {
      const version = await readJson<string>(join(base, 'current.json'));
      if (!/^\.publish-[a-zA-Z0-9]{6}$/.test(version)) throw new Error('书籍版本目录无效');
      return join(base, version);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return base;
    }
  }

  private async readPublished<T>(id: string, file: string): Promise<T> {
    const dir = await this.currentDir(id);
    try {
      return await readJson<T>(join(dir, file));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || dir === await this.currentDir(id)) throw error;
      // A concurrent publish retired the version between resolving and opening the file.
      return this.readPublished(id, file);
    }
  }

  book(id: string) {
    return this.readPublished<EbookItem>(id, 'book.json');
  }

  rawSource(id: string) {
    return this.readPublished<RawSource>(id, 'raw-source.json');
  }

  private bookWrites: Promise<void> = Promise.resolve();
  private mutateBook<T>(write: () => Promise<T>) {
    const pending = this.bookWrites.then(write);
    this.bookWrites = pending.then(() => {}, () => {});
    return pending;
  }
  deleteBook(id: string) {
    return this.mutateBook(() => rm(dirname(this.bookPath(id)), { recursive: true }));
  }
  saveWarmup(id: string, warmup: NonNullable<EbookItem['warmup']>) {
    return this.mutateBook(async () => {
      const book = await this.book(id);
      await atomicWrite(join(await this.currentDir(id), 'book.json'), { ...book, warmup });
    });
  }

  publishBook(book: EbookItem, raw: RawSource, mode: 'create' | 'replace') {
    return this.mutateBook(async () => {
      const base = dirname(this.bookPath(book.id));
      const previous = mode === 'replace' ? await this.currentDir(book.id) : undefined;
      // Stage a new import outside its final directory. A replacement is staged inside
      // the existing book so deleting a book cannot be undone by a late recompile.
      const staging = await mkdtemp(join(previous ? base : dirname(base), '.publish-'));
      try {
        await atomicWrite(join(staging, 'raw-source.json'), raw);
        await atomicWrite(join(staging, 'book.json'), book);
        if (previous) {
          await atomicWrite(join(base, 'current.json'), basename(staging));
        } else {
          try {
            await rename(staging, base);
          } catch (error) {
            if (!['ENOTEMPTY', 'EEXIST'].includes((error as NodeJS.ErrnoException).code || '')) throw error;
            // Retrying after a successful rename reuses this job's published result.
            await this.book(book.id);
            await rm(staging, { recursive: true, force: true });
          }
        }
      } catch (error) {
        await rm(staging, { recursive: true, force: true });
        throw error;
      }
      // Old files are unreachable after the commit. Cleanup cannot invalidate the new edition.
      if (previous === base) {
        await Promise.allSettled(['book.json', 'raw-source.json'].map(
          file => rm(join(base, file), { force: true })
        ));
      } else if (previous) {
        await rm(previous, { recursive: true, force: true }).catch(() => {});
      }
    });
  }

  async library(): Promise<BookSummary[]> {
    const entries = await readdir(join(this.root, 'library'), { withFileTypes: true });
    const { masteredKeys } = await this.readUser('profile');
    const summaries = await Promise.all(
      entries
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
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
