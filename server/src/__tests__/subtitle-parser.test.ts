import { expect, it } from 'vitest';
import { parseFile } from '../ingest/subtitle-parser.js';
import { youtubeId } from '../ingest/youtube.js';

it('cleans rolling VTT, preserves timestamps, speaker changes and pauses', () => {
  const { segments } = parseFile({
    filename: 'demo.vtt',
    content:
      'WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nThe first line\n\n00:00:03.000 --> 00:00:05.000\nThe first line\ncontinues\n\n00:00:05.000 --> 00:00:08.000\n>> [Guest] Next idea\n\n00:00:12.000 --> 00:00:13.000\nNext idea'
  });
  expect(segments.map((s) => s.text)).toEqual(['The first line continues', 'Next idea', 'Next idea']);
  expect(segments[0]).toMatchObject({ startSec: 1.5, endSec: 5 });
  expect(segments[1].speaker).toBe('Guest');
});
it('reads SRT, JSON3 and long plain paragraphs without losing words', () => {
  expect(
    parseFile({ filename: 'a.srt', content: '1\n01:01:01,250 --> 01:01:02,000\nHello' }).segments[0].startSec
  ).toBe(3661.25);
  expect(
    parseFile({
      filename: 'a.json3',
      content: JSON.stringify({
        events: [{ tStartMs: 1500, dDurationMs: 900, segs: [{ utf8: 'One ' }, { utf8: 'two' }] }]
      })
    }).segments[0].text
  ).toBe('One two');
  const content = Array(600).fill('word').join(' ');
  const source = parseFile({ filename: 'a.md', content });
  expect(source.segments.length).toBeGreaterThan(1);
  expect(source.segments.map((s) => s.text).join(' ')).toBe(content);
});
it('recognizes video URL formats', () => {
  for (const base of [
    'https://youtu.be/',
    'https://youtube.com/watch?v=',
    'https://m.youtube.com/live/',
    'https://youtube.com/shorts/',
    'https://www.youtube-nocookie.com/embed/'
  ])
    expect(youtubeId(base + 'abcdefghijk')).toBe('abcdefghijk');
  expect(() => youtubeId('https://example.com/watch?v=abcdefghijk')).toThrow();
});
