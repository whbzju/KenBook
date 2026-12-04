import { expect, it, vi } from 'vitest';
import { fetchTranscript } from 'youtube-transcript-plus';
import { ingestYoutube } from '../ingest/youtube.js';

vi.mock('youtube-transcript-plus', () => ({ fetchTranscript: vi.fn() }));
it('uses the pure Node fallback without yt-dlp, with duration and fractional timestamps', async () => {
  vi.stubEnv('PATH', '/ken-test-no-commands');
  vi.mocked(fetchTranscript).mockResolvedValue({
    videoDetails: { title: 'Lecture', author: 'Channel', lengthSeconds: 12 },
    segments: [{ text: 'First line', offset: 0.75, duration: 1.25, lang: 'en' }]
  } as never);
  try {
    const raw = await ingestYoutube('https://youtu.be/abcdefghijk');
    expect(raw).toMatchObject({
      title: 'Lecture',
      channel: 'Channel',
      videoId: 'abcdefghijk',
      durationSec: 12,
      segments: [{ text: 'First line', startSec: 0.75, endSec: 2 }]
    });
  } finally {
    vi.unstubAllEnvs();
  }
});
