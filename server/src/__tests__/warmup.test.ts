import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it, vi } from 'vitest';
import * as youtube from '../ingest/youtube.js';
import { JsonStore } from '../store/json-store.js';
import { defaultProfile } from '../../../shared/reading.js';
import type { EbookItem } from '../../../shared/types.js';
import { MockHost } from '../ai/mock-host.js';
import { createApp } from '../app.js';
import { captionDigest, reanchorWarmup, verifyWarmup } from '../compiler/warmup.js';
import { parseFile, type RawSource } from '../ingest/subtitle-parser.js';

const raw: RawSource = {
  title: 'Terms of the deal', channel: 'Test', docType: 'transcript',
  segments: [{text: 'Well. They kicked the can', startSec: 0}, {text: 'down the road again.', startSec: 4}]
};
const entry = {
  category: 'idiom', expression: 'kicked the can down the road', pronunciation: 'KICKED the CAN down the ROAD',
  conceptKey: 'kick-the-can-down-the-road', nuance: '把难题推到以后，带批评口吻。',
  sentence: 'They kicked the can down the road again.', translation: '他们又把难题往后拖了。', segmentIndex: 0
};
const context = ['谈判未解决关键问题。', '说话人批评了推迟决定的做法。'];

it('anchors a quote spanning cues, including time zero, and filters duplicates and mastered keys', () => {
  const draft = { context, entries: [entry, entry] };
  const {entries} = verifyWarmup(draft, raw, defaultProfile);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({seconds: 0, sentenceStart: false, sentence: entry.sentence});
  expect(verifyWarmup(draft, raw, {...defaultProfile, masteredKeys: [entry.conceptKey]}).entries).toEqual([]);
  expect(() => verifyWarmup({context, entries: [{...entry, sentence: 'They kicked the can down the road twice.'}]}, raw, defaultProfile)).toThrow();
});

it('recovers a unique quote with a wrong segment hint and rejects partial-word highlights', () => {
  const draft = {context, entries: [{...entry, segmentIndex: 1}]};
  expect(verifyWarmup(draft, raw, defaultProfile).entries[0].segmentIndex).toBe(0);
  expect(() => verifyWarmup({context, entries: [{...entry, expression: 'kick'}]}, raw, defaultProfile)).toThrow();
  const repeated = {...raw, segments: [{text: entry.sentence}, {text: entry.sentence}]};
  expect(() => verifyWarmup({context, entries: [{...entry, segmentIndex: 3}]}, repeated, defaultProfile)).toThrow();
});

it('keeps an ASR correction distinct from the transcript and requires automatic captions', () => {
  const source = {...raw, segments: [{text: 'Read the perspectives first.'}]};
  const draft = {context, entries: [{...entry, expression: 'prospectus', sentence: source.segments[0].text,
    correction: {original: 'perspectives', reason: '上下文正在谈发行文件。'}}]};
  expect(() => verifyWarmup(draft, source, defaultProfile)).toThrow();
  expect(verifyWarmup(draft, {...source, captionSource: 'automatic'}, defaultProfile).entries[0])
    .toMatchObject({sentence: 'Read the prospectus first.', originalSentence: expect.stringContaining('perspectives')});
});

it('makes an import preview available before compilation and can independently backfill the saved book', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ken-warmup-'));
  let release!: () => void;
  let compiling!: () => void;
  const started = new Promise<void>(resolve => { compiling = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const calls: string[] = [];
  let warmups = 0;
  let releaseBackfill!: () => void;
  const backfillGate = new Promise<void>(resolve => { releaseBackfill = resolve; });
  const host = new MockHost(async task => {
    calls.push(task.taskKind);
    if (task.taskKind === 'warmup') {
      if (++warmups === 2) await backfillGate;
      return {context, entries: [entry]};
    }
    if (task.taskKind === 'enrich') return {annotations: [], quotes: [], extensions: []};
    compiling();
    await gate;
    return {
      id: 'episode', docType: 'transcript', title: raw.title, subtitleZh: '谈判', series: '试播', authors: 'A',
      durationOrLength: '8 秒', readingTime: '1 分钟', addedAt: '2026-12-10', tags: [], briefing: context, annotations: {},
      quotes: [], extensions: [], chapters: [{id: 'ch', title: 'The deal', number: '01', gistZh: context[0],
        blocks: [{id: 's0', seconds: 0, timestamp: '00:00', speaker: 'A', paragraphs: [entry.sentence], translationZh: [entry.translation]}]}]
    };
  });
  const app = await createApp(dir, host);
  try {
    const imported = await app.inject({method: 'POST', url: '/api/import/file', payload:
      {filename: 'deal.vtt', captionSource: 'manual', content: 'WEBVTT\n\n00:00:00.000 --> 00:00:08.000\n' + entry.sentence}});
    const jobId = imported.json().jobId;
    await started;
    const preview = await app.inject('/api/jobs/' + jobId + '/warmup');
    expect(preview.json().captionSource).toBe('manual');
    expect(preview.json().entries[0].seconds).toBe(0);
    expect((await app.inject('/api/jobs/' + jobId)).json().status).toBe('running');
    release();
    await app.inject('/api/jobs/' + jobId + '/events');
    const finished = (await app.inject('/api/jobs/' + jobId)).json();
    expect(finished.status, finished.error).toBe('completed');
    const bookId = finished.bookId;
    const bookUrl = '/api/books/' + bookId;
    const before = (await app.inject(bookUrl)).json<EbookItem>();
    const sourceFile = join(dir, 'library', bookId, 'raw-source.json');
    const beforeSource = await readFile(sourceFile, 'utf8');
    const {warmup: _existing, ...legacy} = before;
    await writeFile(join(dir, 'library', bookId, 'book.json'), JSON.stringify(legacy));
    expect(before.warmup).toEqual(preview.json());
    const start = () => app.inject({method: 'POST', url: bookUrl + '/warmup'});
    const count = calls.length;
    const [a, b] = await Promise.all([start(), start()]);
    expect(a.json().jobId).toEqual(b.json().jobId);
    releaseBackfill();
    const done = await app.inject('/api/jobs/' + a.json().jobId + '/events');
    expect(done.body).toContain('"status":"completed"');
    expect(calls.slice(count)).toEqual(['warmup']);
    expect((await app.inject(bookUrl)).json()).toEqual(before);
    expect(await readFile(sourceFile, 'utf8')).toBe(beforeSource);
  } finally {
    release();
    releaseBackfill();
    await app.close();
    await rm(dir, {recursive: true, force: true});
  }
});


it('anchors the expression at the actual caption token when the sentence spans merged cues', () => {
  const source = parseFile({filename: 'episode.json3', content: JSON.stringify({events: [
    {tStartMs: 1200, dDurationMs: 4200, segs: [{utf8: 'Well. They'}]},
    {tStartMs: 5000, dDurationMs: 3700, segs: [{utf8: 'kicked'}, {utf8: ' the can', tOffsetMs: 300}]},
    {tStartMs: 8200, dDurationMs: 2400, segs: [{utf8: 'down the road again.'}]}
  ]})});
  expect(source.segments).toHaveLength(1);
  expect(verifyWarmup({context, entries: [entry]}, source, defaultProfile).entries[0])
    .toMatchObject({seconds: 5, anchorKind: 'word', sentenceAnchor: {seconds: 1.2, exact: false}});
  expect(verifyWarmup({context, entries: [{...entry, expression: 'road'}]}, source, defaultProfile).entries[0])
    .toMatchObject({seconds: 8.2, anchorKind: 'cue'});
  const multi = {...entry, sentence: 'Well. ' + entry.sentence};
  const withOffsets = {...source, timedTokens: source.timedTokens!.map((t, i) =>
    i === 1 ? {...t, seconds: 2.4, exact: true} : t)};
  expect(verifyWarmup({context, entries: [multi]}, withOffsets, defaultProfile).entries[0])
    .toMatchObject({seconds: 5, sentenceAnchor: {seconds: 2.4, exact: true}});
});


it('requires source language, video identity and a unique timing match before issuing a YouTube anchor', () => {
  const source: RawSource = {...raw, videoId:'abcdefghijk', captionTrack:'en-orig', captionLanguage:'en', captionSource:'automatic',
    segments:[{text:entry.sentence, startSec:0, endSec:10}],
    timedTokens:entry.sentence.toLowerCase().replace('.', '').split(' ').map((word,i) => ({word, seconds:i, exact:true}))};
  const verified = verifyWarmup({context,entries:[entry]}, source, defaultProfile);
  expect(verified.sourceDigest).toBe(captionDigest(source));
  expect(verified.entries[0]).toMatchObject({anchorKind:'word',seconds:1,sentenceAnchor:{seconds:0,exact:true}});
  const old = {...verified, sourceDigest:undefined, entries:[{...verified.entries[0],seconds:0}]};
  expect(reanchorWarmup(old,source,defaultProfile)?.entries[0].seconds).toBe(1);
  expect(reanchorWarmup({...old,videoId:'other'},source,defaultProfile)).toBeUndefined();
  expect(() => verifyWarmup({context,entries:[entry]}, {...source,captionLanguage:undefined},defaultProfile)).toThrow();
  expect(() => verifyWarmup({context,entries:[entry]}, {...source,timedTokens:source.timedTokens!.slice(1)},defaultProfile)).toThrow();
});


it('backfills verified quotes without replacing the compiled source when another sentence changed', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ken-legacy-track-'));
  const store = new JsonStore(dir);
  await store.init();
  const videoId = 'abcdefghijk';
  const first = await store.book((await store.library())[0].id);
  const legacy = verifyWarmup({context,entries:[entry]}, raw, defaultProfile);
  const originalText = entry.sentence + ' The speaker supported the proposal.';
  const revisedText = entry.sentence + ' The speaker opposed the proposal.';
  const original = {...raw, videoId, segments:[{text:originalText, startSec:0}]};
  const book = {...first, id:'legacy-test', docType:'transcript' as const, youtubeVideoId:videoId,
    chapters:[{...first.chapters[0],blocks:[{...first.chapters[0].blocks[0], paragraphs:[originalText]}]}],
    warmup:{...legacy,videoId}};
  await store.publishBook(book, original, 'create');
  const native: RawSource = {...raw, videoId, captionTrack:'en-orig', captionLanguage:'en', captionSource:'automatic',
    segments:[{text:revisedText,startSec:4,endSec:25}],
    timedTokens:revisedText.toLowerCase().replaceAll('.', '').split(' ').map((word,i)=>({word,seconds:4+i,exact:true}))};
  const fetchTrack = vi.spyOn(youtube, 'ingestYoutube').mockResolvedValue(native);
  const app = await createApp(dir, new MockHost(() => {throw new Error('Verified entries need no AI rewrite');}));
  try {
    const job = await app.inject({method:'POST',url:'/api/books/legacy-test/warmup'});
    const url = '/api/jobs/' + job.json().jobId;
    await app.inject(url + '/events');
    expect((await app.inject(url)).json().status).toBe('completed');
    expect(fetchTrack).toHaveBeenCalledOnce();
    const published = (await store.book(book.id)).warmup!;
    expect(published).toMatchObject({sourceDigest:captionDigest(native), entries:[{seconds:5,anchorKind:'word'}]});
    expect((await store.book(book.id)).chapters).toEqual(book.chapters);
    expect(await store.rawSource(book.id)).toEqual(original);
    expect(JSON.parse(await readFile(join(dir,'jobs',job.json().jobId,'raw-source.json'), 'utf8'))).toEqual(native);
    await writeFile(join(dir,'jobs',job.json().jobId,'warmup.json'), JSON.stringify(legacy));
    expect((await app.inject(url+'/warmup')).json()).toEqual(published);
  } finally {fetchTrack.mockRestore();await app.close();await rm(dir,{recursive:true,force:true});}
});
