import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fetchTranscript } from 'youtube-transcript-plus';
import { mergeCues, parseFile, type RawSource } from './subtitle-parser.js';

export function youtubeId(input: string): string {
  const url = new URL(input);
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let id = '';
  if (host === 'youtu.be') id = parts[0];
  if (['youtube.com', 'youtube-nocookie.com'].includes(host)) {
    id =
      parts[0] === 'watch'
        ? url.searchParams.get('v') || ''
        : ['live', 'embed', 'shorts', 'v'].includes(parts[0])
          ? parts[1]
          : '';
  }
  if (!['https:', 'http:'].includes(url.protocol) || !/^[A-Za-z0-9_-]{11}$/.test(id || ''))
    throw new Error('请输入有效的 YouTube 视频链接');
  return id;
}

type Captions = Record<string, { ext: string; url: string }[]>;
function englishTrack(tracks: Captions = {}) {
  return Object.entries(tracks)
    .filter(([lang]) => /^en($|[-_])/.test(lang))
    .sort(([a], [b]) => Number(b === 'en') - Number(a === 'en'))
    .flatMap(([, formats]) => formats)
    .find((format) => format.ext === 'json3');
}
export async function ingestYoutube(url: string): Promise<RawSource> {
  const videoId = youtubeId(url);
  const canonical = 'https://www.youtube.com/watch?v=' + videoId;
  try {
    const { stdout } = await promisify(execFile)(
      'yt-dlp',
      [
        '--ignore-config',
        '--no-playlist',
        '--skip-download',
        '--socket-timeout',
        '15',
        '--retries',
        '1',
        '--dump-single-json',
        '--',
        canonical
      ],
      { timeout: 60000, maxBuffer: 24 * 1024 * 1024 }
    );
    const meta = JSON.parse(stdout);
    const track = englishTrack(meta.subtitles) || englishTrack(meta.automatic_captions);
    if (!track) throw new Error('视频缺少英文字幕');
    const response = await fetch(track.url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('英文字幕下载失败');
    return {
      ...parseFile({
        filename: videoId + '.json3',
        content: await response.text(),
        title: meta.title,
        series: meta.channel
      }),
      durationSec: meta.duration,
      videoId
    };
  } catch {
    try {
      const { videoDetails, segments } = await fetchTranscript(videoId, {
        lang: 'en',
        videoDetails: true,
        signal: AbortSignal.timeout(30000)
      });
      const cleaned = mergeCues(
        segments.map((s) => ({ text: s.text, startSec: s.offset, endSec: s.offset + s.duration })),
        true
      );
      if (!cleaned.length) throw new Error('无英文字幕');
      return {
        videoId,
        docType: 'transcript',
        title: videoDetails.title,
        channel: videoDetails.author,
        durationSec: videoDetails.lengthSeconds || cleaned.at(-1)?.endSec,
        segments: cleaned
      };
    } catch {
      throw new Error('无法获取该视频的英文字幕。可重试或直接导入 SRT / VTT 文件。');
    }
  }
}
