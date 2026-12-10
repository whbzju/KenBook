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

export type WarmupCategory = 'stance' | 'idiom' | 'context';
export type CaptionSource = 'automatic' | 'manual' | 'unknown';
export interface ListeningEntry {
  conceptKey?: string;
  category: WarmupCategory;
  expression: string;
  pronunciation: string;
  nuance: string;
  sentence: string;
  translation: string;
  originalSentence: string;
  segmentIndex: number;
  seconds?: number;
  sentenceStart: boolean;
  anchorKind?: 'word' | 'cue';
  sentenceAnchor?: { seconds: number; exact: boolean };
  correction?: { original: string; reason: string };
  uncertain?: boolean;
}
export interface ListeningWarmup {
  sourceDigest?: string;
  captionTrack?: string;
  context: string[];
  entries: ListeningEntry[];
  captionSource: CaptionSource;
  videoId?: string;
}
export interface EbookItem {
  warmup?: ListeningWarmup;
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
  youtubeVideoId?: string;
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
  lastReadAtByBook?: Record<string, string>;
}

export type VaultBook = Pick<EbookItem, 'id' | 'title' | 'annotations' | 'quotes'>;

export interface VaultResult {
  books: VaultBook[];
  unavailableIds: string[];
}

export type BookSummary = Pick<
  EbookItem,
  | 'id'
  | 'docType'
  | 'title'
  | 'subtitleZh'
  | 'series'
  | 'authors'
  | 'durationOrLength'
  | 'readingTime'
  | 'addedAt'
  | 'tags'
> & {
  metrics: { words: number; concepts: [string, AnnType][] };
  totalTerms: number;
  remainingTerms: number;
};

export interface UserProfile {
  englishLevel: string;
  learningDomains: string[];
  familiarDomains: string[];
  annotationPreferences: {
    termDensity: string;
    vocabDensity: string;
    useFamiliarAnalogies: boolean;
    strictAttributionSeparation: boolean;
  };
  masteredKeys: string[];
}

export type UserReadingState = Omit<UserReadingStore, 'masteredKeys'>;
export interface UserData {
  profile: UserProfile;
  state: UserReadingState;
}

export interface AIHostConfig {
  kind:
    | 'openai-api'
    | 'anthropic-api'
    | 'gemini-api'
    | 'codex-cli'
    | 'antigravity-cli'
    | 'claude-cli'
    | 'custom-cli';
  model?: string;
  baseUrl?: string;
  apiKeyEnv?: string;
  cliBinary?: string;
  cliArgsTemplate?: string[];
  timeoutMs?: number;
}

export interface JobRecord {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  stage:
    'queued' | 'ingesting' | 'warming' | 'outlining' | 'compiling' | 'validating' | 'repairing' | 'completed' | 'failed';
  warmupOnly?: boolean;
  warmupReady?: boolean;
  titleHint: string;
  progressPct: number;
  bookId?: string;
  error?: string;
  logs: string[];
  createdAt: string;
  updatedAt: string;
}

export type PrefsPatch = Partial<Omit<ReaderPrefs, 'layers'>> & { layers?: Partial<ReaderPrefs['layers']> };
export type ReadingChange =
  | { route: 'prefs'; body: PrefsPatch }
  | { route: 'mastered'; body: { conceptKey: string; mastered: boolean } }
  | { route: 'starred'; body: { starKey: string; starred: boolean } }
  | { route: 'progress'; body: { bookId: string; progress?: number; lastBlockId?: string; readAt?: string } };
