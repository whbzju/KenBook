import { z } from 'zod';
import { diffArrays } from 'diff';
import type { EbookItem } from '../../../shared/types.js';
import type { RawSource, Segment } from '../ingest/subtitle-parser.js';

const str = z.string().trim().min(1);
const id = str
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((s) => !['__proto__', 'prototype', 'constructor'].includes(s));
const maybe = str.optional();
const sec = z.number().nonnegative().optional();
const block = z.object({
  id,
  speaker: maybe,
  role: z.enum(['host', 'guest']).optional(),
  timestamp: maybe,
  seconds: sec,
  paragraphs: z.array(str).min(1),
  translationZh: z.array(str)
});
const chapter = z.object({
  id,
  number: str,
  timestamp: maybe,
  seconds: sec,
  title: str,
  gistZh: str,
  blocks: z.array(block).min(1)
});
const annotation = z.object({
  id,
  conceptKey: id.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  type: z.enum(['term', 'vocab', 'entity', 'note']),
  term: str,
  cn: str,
  l1: str.max(120),
  l2Mechanism: maybe,
  l2Context: maybe,
  l2Analogy: maybe,
  l2Counter: maybe,
  firstTurnId: id.optional(),
  firstTime: maybe,
  jumpTurnId: id.optional(),
  jumpTime: maybe
});
export const bookSchema = z.object({
  id,
  docType: z.enum(['transcript', 'book']),
  title: str,
  subtitleZh: str,
  series: str,
  authors: str,
  durationOrLength: str,
  readingTime: str,
  totalSeconds: sec,
  videoUrl: maybe,
  youtubeVideoId: id.length(11).optional(),
  addedAt: str,
  tags: z.array(str),
  briefing: z.array(str).min(1),
  chapters: z.array(chapter).min(1),
  annotations: z.record(id, annotation),
  quotes: z.array(
    z.object({
      id,
      text: str,
      zh: str,
      speaker: maybe,
      motif: str,
      occurrences: z.array(z.object({ turnId: id, time: maybe, label: str }))
    })
  ),
  extensions: z.array(
    z.object({
      annId: id,
      kind: z.enum(['历史案例', '关键人物', '提及书目', '核心论文']),
      title: str,
      turnId: id,
      time: maybe,
      summary: str
    })
  )
});
export interface Issue {
  code: string;
  path: (string | number)[];
  message: string;
  blockId?: string;
}
export const tokenPattern = /\{\{(ann|quote):([a-zA-Z0-9_-]+)\|([^{}|]+)\}\}/g;
export function stripMarks(text: string) {
  return text.replace(tokenPattern, '$3');
}
function words(s: string) {
  return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}
function faithful(segments: Segment[], prose: string) {
  const slices = segments.map((s) => words(s.text));
  const source = slices.flat(),
    output = words(prose);
  const total = Math.max(source.length, output.length);
  if (!total) return true;
  const diff = diffArrays(source, output, { maxEditLength: Math.ceil(total * 0.17) + 2 });
  if (!diff) return false;
  let cursor = 0,
    matched = 0;
  const kept = new Uint8Array(source.length);
  for (const part of diff) {
    if (part.added) continue;
    if (!part.removed) {
      matched += part.count;
      kept.fill(1, cursor, cursor + part.count);
    }
    cursor += part.count;
  }
  if (matched / total < 0.92) return false;
  // A long block must not hide the omission of a short source segment inside it.
  cursor = 0;
  for (const slice of slices) {
    const end = cursor + slice.length;
    const count = kept.subarray(cursor, end).reduce((n, bit) => n + bit, 0);
    if (slice.length && count / slice.length < 0.92) return false;
    cursor = end;
  }
  return true;
}
export function validateBook(
  input: unknown,
  raw: RawSource,
  offset = 0,
  externalBlocks?: Set<string>
): { book?: EbookItem; errors: Issue[] } {
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success)
    return {
      errors: parsed.error.issues.map((i) => ({
        code: 'schema',
        path: i.path.map((p) => (typeof p === 'number' ? p : String(p))),
        message: i.message
      }))
    };
  const book = parsed.data,
    errors: Issue[] = [];
  const report = (code: string, path: Issue['path'], message: string, blockId?: string) =>
    errors.push({ code, path, message, blockId });
  const validBlocks = new Set(book.chapters.flatMap((c) => c.blocks.map((b) => b.id)));
  const seen = new Set<string>(),
    chapters = new Set<string>(),
    quoteIds = new Set<string>(),
    used = new Set<string>();
  const checkRef = (target: string | undefined, path: Issue['path']) => {
    if (target && !validBlocks.has(target) && !externalBlocks?.has(target))
      report('reference', path, '缺少正文段落 ' + target);
  };
  if (book.docType !== raw.docType) report('docType', ['docType'], '文档类型与源材料不一致');
  for (const [i, q] of book.quotes.entries()) {
    if (quoteIds.has(q.id)) report('duplicate', ['quotes', i, 'id'], '金句 ID 重复');
    quoteIds.add(q.id);
    q.occurrences.forEach((o, j) => checkRef(o.turnId, ['quotes', i, 'occurrences', j, 'turnId']));
  }
  let cursor = offset,
    previous = -1;
  book.chapters.forEach((ch, ci) => {
    if (chapters.has(ch.id)) report('duplicate', ['chapters', ci, 'id'], '章节 ID 重复');
    chapters.add(ch.id);
    ch.blocks.forEach((b, bi) => {
      const path = ['chapters', ci, 'blocks', bi];
      const issue = (code: string, field: string, message: string) =>
        report(code, [...path, field], message, b.id);
      if (seen.has(b.id)) issue('duplicate', 'id', '段落 ID 重复');
      seen.add(b.id);
      const match = /^s(\d+)(?:-s(\d+))?$/.exec(b.id);
      const start = Number(match?.[1]),
        end = Number(match?.[2] ?? match?.[1]);
      if (!match || start !== cursor || end < start || end >= offset + raw.segments.length) {
        issue('source-range', 'id', '段落 ID 需按顺序覆盖原始语段，从 s' + cursor + ' 开始');
      } else {
        const slice = raw.segments.slice(start - offset, end - offset + 1);
        if (!faithful(slice, b.paragraphs.map(stripMarks).join(' ')))
          issue('fidelity', 'paragraphs', '原文有删改，词序匹配度低于 92%');
        if (
          slice[0].startSec !== undefined &&
          (b.seconds === undefined || Math.abs(slice[0].startSec - b.seconds) > 1)
        )
          issue('timestamp', 'seconds', '时间戳须对应原始字幕');
        if (slice[0].startSec !== undefined && b.seconds !== undefined) {
          b.seconds = slice[0].startSec;
          const whole = Math.floor(b.seconds);
          b.timestamp =
            String(Math.floor(whole / 60)).padStart(2, '0') + ':' + String(whole % 60).padStart(2, '0');
        }
        cursor = end + 1;
      }
      if (b.translationZh.length !== b.paragraphs.length)
        issue('translation', 'translationZh', '每段原文需要完整对齐的译文');
      if (b.seconds !== undefined) {
        if (b.seconds < previous || b.seconds > (raw.durationSec ?? book.totalSeconds ?? Infinity))
          issue('timestamp', 'seconds', '时间戳越界或逆序');
        previous = b.seconds;
      }
      for (const p of b.paragraphs) {
        const residue = p.replace(tokenPattern, (_, kind: string, key: string) => {
          if (kind === 'ann') {
            used.add(key);
            if (!Object.hasOwn(book.annotations, key)) issue('annotation', 'paragraphs', '未定义注释 ' + key);
          } else if (!quoteIds.has(key)) issue('quote', 'paragraphs', '未定义金句 ' + key);
          return '';
        });
        if (/\{\{|\}\}/.test(residue)) issue('markup', 'paragraphs', '标记未闭合或发生嵌套');
      }
    });
    if (ch.blocks[0].seconds !== undefined) {
      ch.seconds = ch.blocks[0].seconds;
      ch.timestamp = ch.blocks[0].timestamp;
    }
  });
  if (cursor !== offset + raw.segments.length)
    report('coverage', ['chapters'], '正文没有完整覆盖全部原始语段');
  for (const [k, a] of Object.entries(book.annotations)) {
    if (a.id !== k) report('reference', ['annotations', k, 'id'], '词条 ID 必须与索引键一致');
    checkRef(a.firstTurnId, ['annotations', k, 'firstTurnId']);
    checkRef(a.jumpTurnId, ['annotations', k, 'jumpTurnId']);
  }
  book.extensions.forEach((ex, i) => {
    used.add(ex.annId);
    checkRef(ex.turnId, ['extensions', i, 'turnId']);
    if (!Object.hasOwn(book.annotations, ex.annId))
      report('reference', ['extensions', i, 'annId'], '延伸索引缺少注释定义');
  });
  if (errors.length) return { errors };
  for (const k of Object.keys(book.annotations)) if (!used.has(k)) delete book.annotations[k];
  return { book, errors };
}
