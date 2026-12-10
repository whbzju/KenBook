import { basename, extname } from 'node:path';
import type { CaptionSource, DocType } from '../../../shared/types.js';

export interface Segment {
  text: string;
  startSec?: number;
  endSec?: number;
  speaker?: string;
}
export interface RawSource {
  captionSource?: CaptionSource;
  captionTrack?: string;
  captionLanguage?: string;
  timedTokens?: { word: string; seconds: number; exact: boolean }[];
  title: string;
  docType: DocType;
  channel: string;
  authors?: string;
  videoId?: string;
  durationSec?: number;
  domainHint?: string;
  segments: Segment[];
}
export interface FileInput {
  captionSource?: CaptionSource;
  filename: string;
  content: string;
  title?: string;
  series?: string;
  authors?: string;
  domainHint?: string;
  docType?: DocType;
}
function clock(value: string) {
  return value
    .replace(',', '.')
    .split(':')
    .reduce((n, part) => n * 60 + Number(part), 0);
}
function clean(text: string) {
  return text
    .replace(/<v\s+([^>]+)>/gi, '>> [$1] ')
    .replace(/<\/?(?:c|i|b|u|v|lang)(?:[.\s][^>]*)?>|<[\d:.]+>/gi, '')
    .replace(/\[(?:music|applause|laughter|snorts|cheering|inaudible|crosstalk|sighs|clears throat)\]/gi, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
function timedCues(content: string): Segment[] {
  const cues: Segment[] = [];
  for (const block of content.trim().split(/\n[ \t]*\n/)) {
    if (/^(NOTE|STYLE|REGION)\b/.test(block)) continue;
    const lines = block.split('\n');
    const index = lines.findIndex((line) => line.includes('-->'));
    if (index < 0) continue;
    const times = lines[index].match(
      /^\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{2}:\d{2}[.,]\d{3})/
    );
    if (!times || clock(times[2]) < clock(times[1])) throw new Error('字幕时间戳格式有误');
    cues.push({
      startSec: clock(times[1]),
      endSec: clock(times[2]),
      text: clean(lines.slice(index + 1).join(' '))
    });
  }
  return cues;
}

// Only trim a rolling prefix during adjacent cues. Preserve deliberate repetitions across pauses or turns.
export function mergeCues(cues: Segment[], rolling: boolean): Segment[] {
  const merged: Segment[] = [];
  let previous: Segment | undefined;
  for (const cue of cues) {
    let text = clean(cue.text);
    if (!text) continue;
    if (rolling && previous && cue.startSec! <= previous.endSec! + 0.05 && !text.startsWith('>>')) {
      const prior = previous.text.split(' '),
        next = text.split(' ');
      for (let n = Math.min(prior.length, next.length); n > 0; n--) {
        if (prior.slice(-n).join(' ') === next.slice(0, n).join(' ')) {
          text = next.slice(n).join(' ');
          break;
        }
      }
    }
    previous = { ...cue, text: clean(cue.text) };
    for (const part of text.split(/(?=>>)/)) {
      const marker = part.match(/^(?:(>>)\s*)?(?:\[([^\]]+)\]\s*)?/);
      const speech = part.slice(marker?.[0].length || 0).trim();
      if (!speech) continue;
      const last = merged.at(-1);
      if (
        last &&
        !marker?.[0] &&
        cue.startSec! - last.endSec! <= 1.8 &&
        last.text.length + speech.length < 850
      ) {
        last.text += ' ' + speech;
        last.endSec = Math.max(last.endSec!, cue.endSec!);
      } else merged.push({ ...cue, text: speech, speaker: marker?.[2] });
    }
  }
  return merged;
}
export function parseFile(input: FileInput): RawSource {
  const ext = extname(input.filename).toLowerCase();
  const content = input.content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  let segments: Segment[];
  let timedTokens: RawSource['timedTokens'];
  if (ext === '.json3') {
    const data = JSON.parse(content) as {
      events: { tStartMs: number; dDurationMs?: number; segs?: { utf8: string; tOffsetMs?: number }[] }[];
    };
    timedTokens = data.events.flatMap(event =>
      (event.segs ?? []).flatMap((part, i) => {
        const words = clean(part.utf8).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
        const hasOffsets = event.segs?.some(s => s.tOffsetMs !== undefined);
        return words.map((word, n) => ({
          word, seconds: (event.tStartMs + (part.tOffsetMs ?? 0)) / 1000,
          exact: n === 0 && (part.tOffsetMs !== undefined || (i === 0 && !!hasOffsets))
        }));
      })
    );
    segments = mergeCues(
      data.events
        .filter((e) => e.segs?.length)
        .map((e) => ({
          startSec: e.tStartMs / 1000,
          endSec: (e.tStartMs + (e.dDurationMs || 0)) / 1000,
          text: e.segs!.map((s) => s.utf8).join('')
        })),
      false
    );
  } else if (ext === '.srt' || ext === '.vtt') {
    segments = mergeCues(timedCues(content), ext === '.vtt');
  } else if (ext === '.txt' || ext === '.md') {
    segments = content
      .split(/\n\s*\n/)
      .flatMap((p) => {
        const words = p.trim().split(/\s+/);
        const parts: Segment[] = [];
        for (let i = 0; i < words.length; i += 160) parts.push({ text: words.slice(i, i + 160).join(' ') });
        return parts;
      })
      .filter((s) => s.text);
  } else throw new Error('不支持的字幕或文本格式');
  if (!segments.length) throw new Error('没有可读的字幕或正文');
  return {
    title: input.title || basename(input.filename, ext),
    channel: input.series || '本地导入',
    authors: input.authors,
    domainHint: input.domainHint,
    captionSource: input.captionSource,
    timedTokens,
    docType: input.docType || (segments[0].startSec === undefined ? 'book' : 'transcript'),
    durationSec: segments.at(-1)?.endSec,
    segments
  };
}
