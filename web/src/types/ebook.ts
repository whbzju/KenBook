export type DocType = 'transcript' | 'book';
export type AnnType = 'term' | 'vocab' | 'entity' | 'note';
export type ThemeMode = 'paper' | 'eink' | 'night';
export type FontMode = 'serif' | 'sans';
export type SizeMode = 'sm' | 'md' | 'lg';
export type TranslationMode = 'hidden' | 'bilingual';

export interface AnnotationEntry {
  id: string;
  /** Canonical concept key shared across books (e.g. "sharpe-ratio") */
  conceptKey?: string;
  type: AnnType;
  term: string;
  cn: string;
  l1: string;
  l2Mechanism?: string;
  l2Context?: string;
  l2Analogy?: string;
  l2Counter?: string;
  firstTurnId?: string;
  firstTime?: string;
  jumpTurnId?: string;
  jumpTime?: string;
}

export interface QuoteOccurrence {
  turnId: string;
  time?: string;
  label: string;
}

export interface QuoteEntry {
  id: string;
  text: string;
  zh: string;
  speaker?: string;
  motif: string;
  occurrences: QuoteOccurrence[];
}

export interface ExtensionEntry {
  annId: string;
  kind: '历史案例' | '关键人物' | '提及书目' | '核心论文';
  title: string;
  turnId: string;
  time?: string;
  summary: string;
}

export interface ReadingBlock {
  id: string;
  /** Only set for transcript mode */
  speaker?: string;
  role?: 'host' | 'guest';
  timestamp?: string;
  seconds?: number;
  /** Original unedited prose paragraphs with {{ann:id|text}} and {{quote:id|text}} */
  paragraphs: string[];
  /** Pre-compiled fluent Chinese translation, 1-to-1 with paragraphs */
  translationZh: string[];
}

export interface Chapter {
  id: string;
  number: string;
  timestamp?: string;
  seconds?: number;
  title: string;
  gistZh: string;
  blocks: ReadingBlock[];
}

export interface EbookItem {
  id: string;
  docType: DocType;
  title: string;
  subtitleZh: string;
  series: string;
  authors: string;
  durationOrLength: string;
  readingTime: string;
  totalSeconds?: number;
  videoUrl?: string;
  addedAt: string;
  tags: string[];
  briefing: string[];
  chapters: Chapter[];
  annotations: Record<string, AnnotationEntry>;
  quotes: QuoteEntry[];
  extensions: ExtensionEntry[];
}

export interface ReaderPrefs {
  theme: ThemeMode;
  font: FontMode;
  size: SizeMode;
  pureMode: boolean;
  translationMode: TranslationMode;
  layers: Record<AnnType, boolean>;
}

export interface UserReadingStore {
  prefs: ReaderPrefs;
  /** Canonical conceptKeys or annotation IDs mastered across ALL books */
  masteredKeys: string[];
  /** Starred items as "bookId::q::quoteId" or "bookId::ann::annId" */
  starredItems: string[];
  /** Reading progress 0..100 per bookId */
  progressByBook: Record<string, number>;
  /** Last visited blockId per bookId */
  lastBlockByBook: Record<string, string>;
}
