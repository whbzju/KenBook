import type { ListeningWarmup } from './types.js';

export function needsSentenceAnchors(warmup: ListeningWarmup) {
  return !!warmup.videoId && warmup.entries.some(entry => !entry.sentenceAnchor);
}

// A short target such as "tar" must not highlight the middle of "target".
export function expressionOffset(sentence: string, expression: string): number {
  if (!expression) return -1;
  const haystack = sentence.toLowerCase();
  const needle = expression.toLowerCase();
  const word = /[\p{L}\p{N}]/u;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const before = sentence.slice(at - 1, at);
    const after = sentence.charAt(at + expression.length);
    if (!(word.test(needle[0]) && word.test(before)) &&
        !(word.test(needle[needle.length - 1]) && word.test(after))) return at;
  }
  return -1;
}
