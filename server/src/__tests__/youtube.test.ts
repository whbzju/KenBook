import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { fetchTranscript } from 'youtube-transcript-plus';
import { englishTrack, ingestYoutube } from '../ingest/youtube.js';

vi.mock('youtube-transcript-plus', () => ({ fetchTranscript: vi.fn() }));
it('uses the pure Node fallback without yt-dlp, with duration and fractional timestamps', async () => {
  vi.stubEnv('PATH', '/ken-test-no-commands');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('')));
  vi.mocked(fetchTranscript).mockImplementation((async (_id: string, options: {transcriptFetch: (input: object) => Promise<Response>}) => {
    await options.transcriptFetch({url: 'https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=en&kind=asr'});
    return {
    videoDetails: { videoId: 'abcdefghijk', title: 'Lecture', author: 'Channel', lengthSeconds: 12 },
    segments: [{ text: 'First line', offset: 0.75, duration: 1.25, lang: 'en' }]
    };
  }) as never);
  try {
    const raw = await ingestYoutube('https://youtu.be/abcdefghijk');
    expect(raw).toMatchObject({
      title: 'Lecture',
      channel: 'Channel',
      videoId: 'abcdefghijk',
      captionLanguage: 'en', captionSource: 'automatic', timedTokens: [{word: 'first', seconds: 0.75, exact: false}, {word: 'line', seconds: 0.75, exact: false}],
      durationSec: 12,
      segments: [{ text: 'First line', startSec: 0.75, endSec: 2 }]
    });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});


it.skipIf(process.platform === 'win32')('reports caption rate limiting without issuing a fallback request', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ken-ytdlp-test-'));
  const fake = [
    '#!' + process.execPath,
    "if (!process.argv.includes('--ignore-no-formats-error')) process.exit(2);",
    "if (process.argv.includes('--dump-single-json')) console.log(JSON.stringify({id:'abcdefghijk',automatic_captions:{en:[{ext:'json3',url:'https://captions.test/track?lang=en&v=abcdefghijk'}],'en-orig':[{ext:'json3',url:'https://captions.test/track?lang=en&v=abcdefghijk'}]}}));",
    "else if (process.argv.includes('ken-original-en')) { console.error('HTTP Error 429: Too Many Requests'); process.exit(1); } else process.exit(2);"
  ].join('\n');
  try {
    await writeFile(join(dir, 'yt-dlp'), fake, {mode:0o700});
    vi.stubEnv('PATH', dir);
    vi.mocked(fetchTranscript).mockClear();
    await expect(ingestYoutube('https://youtu.be/abcdefghijk')).rejects.toThrow('HTTP 429');
    expect(fetchTranscript).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, {recursive:true, force:true});
  }
});


it('pins native English JSON3 even when an English track key contains translated formats', () => {
  const translated = { ext: 'json3', url: 'https://example.test/timedtext?lang=ru&tlang=en' };
  const native = { ext: 'json3', url: 'https://example.test/timedtext?lang=en' };
  expect(englishTrack({en: [translated, native, translated]})).toEqual({lang: 'en', format: native});
  expect(englishTrack({en: [translated]})).toBeUndefined();
  expect(englishTrack({en: [native], 'en-orig': [native]}, 'en-orig')?.lang).toBe('en-orig');
});

it('rejects a translated fallback request before any transcript download', async () => {
  vi.stubEnv('KEN_YTDLP_BIN', '/nonexistent/ken-ytdlp');
  const download = vi.fn();
  vi.stubGlobal('fetch', download);
  vi.mocked(fetchTranscript).mockImplementation((async (_id: string, options: {transcriptFetch: (input: object) => Promise<Response>}) =>
    options.transcriptFetch({url: 'https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=fr&tlang=en'})) as never);
  try {
    await expect(ingestYoutube('https://youtu.be/abcdefghijk')).rejects.toThrow('字幕');
    expect(download).not.toHaveBeenCalled();
    expect(englishTrack({en:[{ext:'json3',url:'https://example.test/?v=wrong&lang=en'}]}, 'en', 'abcdefghijk')).toBeUndefined();
    expect(englishTrack({en:[{ext:'json3',url:'https://example.test/?v=abcdefghijk'}]}, 'en', 'abcdefghijk')).toBeUndefined();
  } finally {vi.unstubAllEnvs(); vi.unstubAllGlobals();}
});
