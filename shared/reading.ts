import type { AnnType, BookSummary, EbookItem, PrefsPatch, ReaderPrefs, UserProfile, UserReadingState } from './types.js';

export const defaultProfile: UserProfile = {
  englishLevel: 'upper-intermediate',
  learningDomains: ['investing', 'finance', 'quantitative-trading', 'macroeconomics'],
  familiarDomains: ['software-engineering', 'ai'],
  annotationPreferences: {
    termDensity: 'comprehensive',
    vocabDensity: 'idioms-and-nuance-only',
    useFamiliarAnalogies: true,
    strictAttributionSeparation: true
  },
  masteredKeys: []
};

export const defaultState: UserReadingState = {
  prefs: {
    theme: 'paper',
    font: 'serif',
    size: 'md',
    pureMode: false,
    translationMode: 'hidden',
    layers: { term: true, vocab: true, entity: true, note: true }
  },
  starredItems: [],
  progressByBook: {},
  lastBlockByBook: {}
};

export function patchPrefs(prefs: ReaderPrefs, patch: PrefsPatch): ReaderPrefs {
  return { ...prefs, ...patch, layers: { ...prefs.layers, ...patch.layers } };
}

export function setMembership(keys: string[], key: string, selected: boolean): string[] {
  return selected ? [...new Set([...keys, key])] : keys.filter((item) => item !== key);
}

const MARK_RE = /\{\{(?:ann|quote):[a-zA-Z0-9_-]+\|([^{}|]+)\}\}/g;

function wordsPerMinuteFor(englishLevel?: string): number {
  const lvl = (englishLevel || '').toLowerCase();
  if (/native|c2|fluent/.test(lvl)) return 175;
  if (/advanced|c1/.test(lvl)) return 130;
  if (/beginner|a1|a2|b1|(^|[^a-z])intermediate/.test(lvl) && !/upper/.test(lvl)) return 80;
  return 100; // upper-intermediate non-native deep study baseline
}

function formatWords(words: number): string {
  if (words < 1000) return `${words} 词`;
  return `${(words / 1000).toFixed(1).replace(/\.0$/, '')}k 词`;
}

function formatRange(lowMin: number, highMin: number): string {
  if (highMin < 10) {
    return `精读约 ${Math.max(1, Math.round((lowMin + highMin) / 2))} 分钟`;
  }
  if (highMin < 60) {
    const lo = Math.max(5, Math.round(lowMin / 5) * 5);
    const hi = Math.max(lo, Math.round(highMin / 5) * 5);
    return lo === hi ? `精读约 ${lo} 分钟` : `精读约 ${lo}–${hi} 分钟`;
  }
  const loH = Math.max(1, Math.round(lowMin / 30) / 2);
  const hiH = Math.max(loH, Math.round(highMin / 30) / 2);
  return loH === hiH ? `精读约 ${loH} 小时` : `精读约 ${loH}–${hiH} 小时`;
}

export function readingMetrics(book: Pick<EbookItem, 'chapters' | 'annotations'>) {
  let words = 0;
  for (const ch of book.chapters) {
    for (const blk of ch.blocks) {
      for (const p of blk.paragraphs) {
        const plain = p.replace(MARK_RE, '$1').trim();
        if (plain) words += plain.split(/\s+/).length;
      }
    }
  }

  const concepts = Object.entries(book.annotations).map(([id, ann]): [string, AnnType] => [
    ann.conceptKey || id, ann.type
  ]);
  return { words, concepts };
}

export function readingTimeFromMetrics(
  { words, concepts }: ReturnType<typeof readingMetrics>, mastered: Set<string>, englishLevel?: string
) {
  let frictionMin = 0;
  for (const [key, type] of concepts) {
    if (mastered.has(key)) continue;
    frictionMin += (type === 'term' ? 20 : type === 'note' ? 25 : 10) / 60;
  }

  const baseMin = words / wordsPerMinuteFor(englishLevel);
  const lowMin = Math.max(1, Math.round(baseMin + frictionMin * 0.6));
  const highMin = Math.max(lowMin, Math.round(baseMin * 1.05 + frictionMin * 1.15));
  return { words, label: `${formatWords(words)} · ${formatRange(lowMin, highMin)}` };
}

export function estimateReadingTime(
  book: Pick<EbookItem, 'chapters' | 'annotations'>, masteredKeys: string[] = [], englishLevel?: string
) {
  return readingTimeFromMetrics(readingMetrics(book), new Set(masteredKeys), englishLevel);
}

export function shelfEntry(book: EbookItem) {
  const { id, docType, title, subtitleZh, series, authors, durationOrLength, readingTime, addedAt, tags } = book;
  return { id, docType, title, subtitleZh, series, authors, durationOrLength, readingTime, addedAt, tags,
    metrics: readingMetrics(book) };
}

export function bookSummary(entry: ReturnType<typeof shelfEntry>, mastered: Set<string>, level?: string): BookSummary {
  const { metrics } = entry;
  const terms = metrics.concepts.filter(([, type]) => type === 'term');
  return { ...entry, readingTime: readingTimeFromMetrics(metrics, mastered, level).label,
    totalTerms: terms.length, remainingTerms: terms.filter(([key]) => !mastered.has(key)).length };
}
