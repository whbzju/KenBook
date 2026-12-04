import { expect, it } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MockHost } from '../ai/mock-host.js';
import type { CompileTaskInput } from '../ai/types.js';
import { parseFile, type Segment } from '../ingest/subtitle-parser.js';
import { compile } from '../compiler/pipeline.js';
import { validateBook } from '../compiler/validator.js';
import { defaultProfile } from '../../../shared/reading.js';
import type { EbookItem } from '../../../shared/types.js';
import { createApp } from '../app.js';

const file = {
  filename: 'risk.vtt',
  content:
    'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nRisk can be measured in many ways.\n\n00:00:06.000 --> 00:00:09.000\nThe clock is running.'
};
const raw = parseFile(file);
function draft(segments: (Segment & { index: number })[]): EbookItem {
  return {
    id: 'fixture',
    docType: 'transcript',
    title: 'Risk',
    subtitleZh: '风险与时间',
    series: 'Study',
    authors: 'Reader',
    durationOrLength: '9 秒',
    readingTime: '1 分钟',
    addedAt: '2026-12-04',
    tags: [],
    briefing: ['风险的衡量方式'],
    chapters: [
      {
        id: 'ch',
        number: '01',
        title: 'Risk',
        gistZh: '如何衡量风险',
        blocks: segments.map((s) => ({
          id: 's' + s.index,
          speaker: 'Reader',
          timestamp: '00:00',
          seconds: s.startSec,
          paragraphs: [s.text],
          translationZh: ['本段译文。']
        }))
      }
    ],
    annotations: {},
    quotes: [],
    extensions: []
  };
}
const indexed = raw.segments.map((s, index) => ({ ...s, index }));
it.each(['fidelity', 'markup', 'annotation', 'translation', 'reference', 'timestamp', 'coverage'])(
  'rejects %s',
  (code) => {
    const book = draft(indexed),
      b = book.chapters[0].blocks[0];
    if (code === 'fidelity') b.paragraphs = ['Risk.'];
    if (code === 'markup') b.paragraphs = ['{{quote:q|{{ann:a|Risk}}}} can be measured in many ways.'];
    if (code === 'annotation') b.paragraphs = [b.paragraphs[0].replace('Risk', '{{ann:r|Risk}}')];
    if (code === 'translation') b.translationZh = [];
    if (code === 'reference')
      book.extensions = [{ kind: '关键人物', annId: 'missing', turnId: 'unknown', title: 'X', summary: 'X' }];
    if (code === 'timestamp') b.seconds = 82;
    if (code === 'coverage') book.chapters[0].blocks.pop();
    expect(validateBook(book, raw).errors.map((e) => e.code)).toContain(code);
  }
);
it('repairs a single failed field; rejects a draft after two unsuccessful repairs', async () => {
  let repairs = 0;
  let correct = true;
  const host = new MockHost((input) => {
    if (input.taskKind === 'repair') {
      repairs++;
      return {
        changes: [
          {
            path: ['chapters', 0, 'blocks', 0, 'translationZh'],
            value: correct ? ['可以用多种方式衡量风险。'] : []
          }
        ]
      };
    }
    const book = draft(indexed);
    book.chapters[0].blocks[0].translationZh = [];
    return book;
  });
  expect(
    (await compile(raw, defaultProfile, host, '/unused', 'test', async () => {})).chapters[0].blocks[0]
      .translationZh
  ).toHaveLength(1);
  expect(repairs).toBe(1);
  repairs = 0;
  correct = false;
  await expect(compile(raw, defaultProfile, host, '/unused', 'test', async () => {})).rejects.toThrow(
    '质检失败'
  );
  expect(repairs).toBe(2);
});
it('maps long chapters, namespaces repeated IDs, and restores the outline in order', async () => {
  const text = Array(1020).fill('risk').join(' ');
  const segments = Array.from({ length: 4 }, (_, i) => ({ text, startSec: i, endSec: i + 1 }));
  const calls: string[] = [];
  const host = new MockHost((task) => {
    calls.push(task.taskKind);
    if (task.taskKind === 'outline')
      return {
        title: 'Risk',
        subtitleZh: '风险',
        series: 'Study',
        authors: 'A',
        tags: [],
        briefing: ['风险'],
        speakers: [],
        coreMotifs: [],
        chapters: [
          { title: 'Intro', gistZh: '导读', startSegmentIndex: 0, endSegmentIndex: 2 },
          { title: 'End', gistZh: '结论', startSegmentIndex: 3, endSegmentIndex: 3 }
        ]
      };
    const b = draft((task.payload as { segments: typeof indexed }).segments);
    b.annotations.r = { id: 'r', conceptKey: 'risk', term: 'risk', cn: '风险', type: 'term', l1: '风险' };
    for (const block of b.chapters[0].blocks)
      block.paragraphs[0] = block.paragraphs[0].replace('risk', '{{ann:r|risk}}');
    return b;
  });
  const book = await compile({ ...raw, segments }, defaultProfile, host, '/unused', 'long', async () => {});
  expect(calls.filter((c) => c === 'compile-chunk')).toHaveLength(3);
  expect(book.chapters.map((c) => c.title)).toEqual(['Intro', 'End']);
  expect(Object.values(book.annotations).map((a) => a.firstTurnId)).toEqual(['s0']);
});

it('imports through REST and SSE, reuses raw text after failure and publishes a readable book', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ken-import-'));
  let broken = true;
  const host = new MockHost((task: CompileTaskInput) => {
    if (broken) throw new Error('test outage');
    return draft((task.payload as { segments: typeof indexed }).segments);
  });
  const app = await createApp(dir, host);
  try {
    const result = await app.inject({ method: 'POST', url: '/api/import/file', payload: file });
    expect(result.statusCode).toBe(202);
    const { jobId } = result.json();
    const events = '/api/jobs/' + jobId + '/events';
    expect((await app.inject(events)).body).toContain('"stage":"failed"');
    const cache = join(dir, 'jobs', jobId, 'raw-source.json');
    const saved = await readFile(cache, 'utf8');
    expect(JSON.parse(saved).segments[1].startSec).toBe(6);
    broken = false;
    expect((await app.inject({ method: 'POST', url: '/api/jobs/' + jobId + '/retry' })).statusCode).toBe(202);
    const stream = await app.inject(events);
    expect(stream.headers['content-type']).toBe('text/event-stream');
    expect(stream.body).toContain('"stage":"completed"');
    const { bookId } = (await app.inject('/api/jobs/' + jobId)).json();
    expect((await app.inject('/api/books/' + bookId)).json().chapters[0].blocks).toHaveLength(2);
    expect(await readFile(join(dir, 'library', bookId, 'raw-source.json'), 'utf8')).toBe(saved);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

it('detects a missing short source segment even inside an otherwise faithful merged block', () => {
  const first = Array(100).fill('long').join(' ');
  const source = { ...raw, segments: [{ text: first }, { text: 'Short conclusion.' }] };
  const book = draft([{ index: 0, text: first }]);
  book.chapters[0].blocks[0].id = 's0-s1';
  expect(validateBook(book, source).errors.map((e) => e.code)).toContain('fidelity');
});
