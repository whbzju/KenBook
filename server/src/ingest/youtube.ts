import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const english = (lang: string) => /^en(?:[-_][a-z0-9]+)*$/i.test(lang);

function nativeLanguage(url: string, videoId?: string) {
  if (!URL.canParse(url)) return undefined;
  const params = new URL(url).searchParams;
  const lang = params.get('lang');
  if (!lang || !english(lang) || params.has('tlang') || (videoId && params.get('v') !== videoId)) return undefined;
  return lang;
}

export function hasNativeCaptions(raw: RawSource, videoId: string) {
  return raw.videoId === videoId && !!raw.captionLanguage && english(raw.captionLanguage) &&
    !!raw.captionTrack && !!raw.timedTokens?.length;
}

export function englishTrack(tracks: Captions = {}, preferred = 'en', videoId?: string) {
  const rank = (lang: string) => lang === preferred ? 0 : lang === 'en' ? 1 : 2;
  for (const [lang, formats] of Object.entries(tracks).sort(([a], [b]) => rank(a) - rank(b))) {
    if (!english(lang)) continue;
    const format = formats.find(f => f.ext === 'json3' && nativeLanguage(f.url, videoId));
    if (format) return { lang, format };
  }
}
const run = promisify(execFile);
const options = { timeout: 60000, maxBuffer: 24 * 1024 * 1024 };
const common = ['--ignore-config', '--ignore-no-formats-error', '--no-playlist', '--skip-download',
  '--socket-timeout', '15', '--retries', '0'];

function diagnose(error: unknown): string {
  const e = error as {stderr?: string; message?: string; code?: string; cause?: {code?: string}; killed?: boolean};
  const detail = [e.stderr,e.message,e.code,e.cause?.code].join(' ');
  if (/HTTP (?:Error )?429|Too Many Requests/i.test(detail)) return 'YouTube 字幕请求受到限流（HTTP 429），请稍后再试。';
  if (/timeout|timed out/i.test(detail) || e.killed) return '连接 YouTube 超时';
  if (/HTTP (?:Error )?403|Forbidden/i.test(detail)) return 'YouTube 拒绝了访问（HTTP 403）';
  if (/needs to be reloaded|nsig extraction failed/i.test(detail)) return 'yt-dlp 未能解析 YouTube 播放器响应';
  if (/ENOENT/.test(detail)) return '找不到 yt-dlp 可执行程序或字幕文件';
  if (/英文字幕|transcript.*(?:unavailable|disabled|not available)/i.test(detail)) return '没有可用的英文字幕';
  return '无法读取 YouTube 字幕响应';
}

export async function ingestYoutube(url: string): Promise<RawSource> {
  const videoId = youtubeId(url);
  const binary = process.env.KEN_YTDLP_BIN || 'yt-dlp';
  const canonical = 'https://www.youtube.com/watch?v=' + videoId;
  try {
    const { stdout } = await run(binary, [...common, '--dump-single-json', '--', canonical], options);
    const meta = JSON.parse(stdout);
    if (meta.id !== videoId) throw new Error('视频标识不匹配');
    if (meta.language && !english(meta.language)) throw new Error('原视频音轨并非英语');
    const manual = englishTrack(meta.subtitles, 'en', videoId);
    const track = manual || englishTrack(meta.automatic_captions, 'en-orig', videoId);
    if (!track) throw new Error('无英文字幕');
    // Reuse the extractor's network settings for the timed-text request, without fetching the player again.
    const dir = await mkdtemp(join(tmpdir(), 'ken-caption-'));
    try {
      const info = join(dir,'source.info.json');
      const { lang, format } = track;
      // One language key can contain many translations. Pin the actual source URL.
      // yt-dlp can re-extract on download errors. A private alias cannot resolve
      // to another English rendering in that fresh metadata.
      const alias = 'ken-original-en';
      meta.subtitles = manual ? { [alias]: [format] } : {};
      meta.automatic_captions = manual ? {} : { [alias]: [format] };
      delete meta.requested_subtitles;
      await writeFile(info, JSON.stringify(meta), {mode:0o600});
      await run(binary, [...common, '--load-info-json', info, manual ? '--write-subs' : '--write-auto-subs',
        '--sub-langs', alias, '--sub-format', 'json3', '-o', join(dir,'source.%(ext)s')], options);
      const content = await readFile(join(dir,'source.' + alias + '.json3'),'utf8');
      return {...parseFile({filename:videoId+'.json3',content,title:meta.title,series:meta.channel}),
        captionSource:manual ? 'manual' : 'automatic', captionTrack:lang, captionLanguage:nativeLanguage(format.url, videoId), durationSec:meta.duration, videoId};
    } finally {
      await rm(dir,{recursive:true,force:true});
    }
  } catch (primaryError) {
    if (primaryError instanceof Error && ['原视频音轨并非英语', '视频标识不匹配'].includes(primaryError.message)) throw primaryError;
    const primary = diagnose(primaryError);
    if (primary.includes('HTTP 429')) throw new Error(primary);
    try {
      let language: string | undefined;
      let automatic = false;
      const { videoDetails, segments } = await fetchTranscript(videoId, {
        lang: 'en',
        videoDetails: true,
        transcriptFetch: async ({ url, headers, userAgent, signal }) => {
          language = nativeLanguage(url, videoId);
          if (!language) throw new Error('备用通道未提供原视频的英语字幕');
          automatic = new URL(url).searchParams.get('kind') === 'asr';
          return fetch(url, { headers: { ...headers, 'User-Agent': userAgent || 'KenBook' }, signal, redirect: 'error' });
        },
        signal: AbortSignal.timeout(30000)
      });
      if (!language || videoDetails.videoId !== videoId) throw new Error('无法核对英语字幕来源');
      const cleaned = mergeCues(
        segments.map((s) => ({ text: s.text, startSec: s.offset, endSec: s.offset + s.duration })),
        true
      );
      if (!cleaned.length) throw new Error('无英文字幕');
      return {
        videoId,
        captionLanguage: language,
        captionTrack: language,
        captionSource: automatic ? 'automatic' : 'manual',
        timedTokens: segments.flatMap(s => (s.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map(word =>
          ({ word, seconds: s.offset, exact: false }))),
        docType: 'transcript',
        title: videoDetails.title,
        channel: videoDetails.author,
        durationSec: videoDetails.lengthSeconds || cleaned.at(-1)?.endSec,
        segments: cleaned
      };
    } catch (fallbackError) {
      throw new Error('英文字幕获取失败。主通道：' + primary + '。备用通道：' + diagnose(fallbackError) + '。可导入 SRT / VTT 文件。');
    }
  }
}
