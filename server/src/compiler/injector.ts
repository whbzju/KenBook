import { z } from 'zod';
import type { AnnotationEntry, EbookItem } from '../../../shared/types.js';
import { tokenPattern } from './validator.js';

const str = z.string().trim().min(1);
const slug = z
  .string()
  .trim()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const id = str
  .regex(/^[a-zA-Z0-9_-]+$/)
  .refine((s) => !['__proto__', 'prototype', 'constructor'].includes(s));

export const enrichmentSchema = z.object({
  annotations: z
    .array(
      z.object({
        blockId: id,
        paragraphIndex: z.number().int().nonnegative(),
        exactSpan: str.max(180),
        conceptKey: slug,
        type: z.enum(['term', 'vocab', 'entity', 'note']),
        term: str.max(140),
        cn: str.max(120),
        l1: str.max(120),
        l2Mechanism: str.optional(),
        l2Context: str.optional(),
        l2Analogy: str.optional(),
        l2Counter: str.optional(),
        jumpTurnId: id.optional(),
        jumpTime: str.optional()
      })
    )
    .default([]),
  quotes: z
    .array(
      z.object({
        blockId: id,
        paragraphIndex: z.number().int().nonnegative(),
        exactSpan: str.max(360),
        zh: str,
        motif: str,
        speaker: str.optional()
      })
    )
    .default([]),
  extensions: z
    .array(
      z.object({
        conceptKey: slug,
        kind: z.enum(['历史案例', '关键人物', '提及书目', '核心论文']),
        title: str,
        turnId: id,
        time: str.optional(),
        summary: str
      })
    )
    .default([])
});

export type EnrichmentPatch = z.infer<typeof enrichmentSchema>;

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a paragraph into plain text segments vs existing {{ann:...}} / {{quote:...}} tokens
 * so new annotations can NEVER nest inside or corrupt existing markup.
 */
function injectSpanOutsideTokens(
  paragraph: string,
  exactSpan: string,
  wrap: (matchedText: string) => string
): string | null {
  const cleanSpan = exactSpan.trim();
  if (!cleanSpan || /[{}|]/.test(cleanSpan)) return null;

  const segments: { text: string; isToken: boolean }[] = [];
  let cursor = 0;
  for (const m of paragraph.matchAll(tokenPattern)) {
    const start = m.index!;
    if (start > cursor) segments.push({ text: paragraph.slice(cursor, start), isToken: false });
    segments.push({ text: m[0], isToken: true });
    cursor = start + m[0].length;
  }
  if (cursor < paragraph.length) segments.push({ text: paragraph.slice(cursor), isToken: false });

  // Try exact match first, then case-insensitive word-boundary match preserving original prose casing.
  const wordBoundaryRe = new RegExp(
    `(^|[^\\p{L}\\p{N}])(${escapeRegex(cleanSpan)})(?=$|[^\\p{L}\\p{N}])`,
    'iu'
  );

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.isToken) continue;

      if (pass === 0) {
        const idx = seg.text.indexOf(cleanSpan);
        if (idx !== -1) {
          const before = idx > 0 ? seg.text[idx - 1] : '';
          const after = idx + cleanSpan.length < seg.text.length ? seg.text[idx + cleanSpan.length] : '';
          const startsWord = /^[\p{L}\p{N}]/u.test(cleanSpan);
          const endsWord = /[\p{L}\p{N}]$/u.test(cleanSpan);
          if (
            (!startsWord || !before || !/[\p{L}\p{N}]/u.test(before)) &&
            (!endsWord || !after || !/[\p{L}\p{N}]/u.test(after))
          ) {
            seg.text =
              seg.text.slice(0, idx) + wrap(cleanSpan) + seg.text.slice(idx + cleanSpan.length);
            return segments.map((s) => s.text).join('');
          }
        }
      } else {
        const m = wordBoundaryRe.exec(seg.text);
        if (m) {
          const prefix = m[1];
          const matched = m[2];
          const startIdx = m.index + prefix.length;
          seg.text =
            seg.text.slice(0, startIdx) + wrap(matched) + seg.text.slice(startIdx + matched.length);
          return segments.map((s) => s.text).join('');
        }
      }
    }
  }
  return null;
}

/**
 * Deterministically merges Pass 2 EnrichmentPatch into a validated EbookItem chunk.
 * Preserves 100% verbatim prose fidelity and guarantees zero nested markup.
 */
export function applyEnrichment(
  book: EbookItem,
  rawPatch: unknown,
  masteredKeys: string[],
  validExternalBlocks?: Set<string>
): { book: EbookItem; injectedCount: number } {
  const parsed = enrichmentSchema.safeParse(rawPatch);
  if (!parsed.success) return { book, injectedCount: 0 };

  const next = structuredClone(book);
  const patch = parsed.data;
  const mastered = new Set(masteredKeys);
  const blocksById = new Map(next.chapters.flatMap((c) => c.blocks.map((b) => [b.id, b])));
  const conceptToAnnId = new Map<string, string>();
  for (const [aid, entry] of Object.entries(next.annotations)) {
    conceptToAnnId.set(`${entry.type}:${entry.conceptKey || aid}`, aid);
  }

  let injectedCount = 0;
  let seq = 0;

  const isValidBlock = (bid?: string) =>
    Boolean(bid && (blocksById.has(bid) || validExternalBlocks?.has(bid)));

  // 1. Inject annotations (sorted longest-span first within same paragraph to minimize fragmentation)
  const sortedAnns = [...patch.annotations].sort((a, b) => b.exactSpan.length - a.exactSpan.length);
  for (const item of sortedAnns) {
    if (mastered.has(item.conceptKey)) continue;
    const block = blocksById.get(item.blockId);
    if (!block || item.paragraphIndex >= block.paragraphs.length) continue;

    const sig = `${item.type}:${item.conceptKey}`;
    let annId = conceptToAnnId.get(sig);
    if (!annId) {
      annId = `e-${item.conceptKey}`;
      while (Object.hasOwn(next.annotations, annId)) annId = `e${++seq}-${item.conceptKey}`;
    }

    const updated = injectSpanOutsideTokens(
      block.paragraphs[item.paragraphIndex],
      item.exactSpan,
      (matched) => `{{ann:${annId}|${matched}}}`
    );
    if (!updated) continue;

    block.paragraphs[item.paragraphIndex] = updated;
    injectedCount++;

    const existing = next.annotations[annId];
    const safeJumpId = isValidBlock(item.jumpTurnId) ? item.jumpTurnId : undefined;
    if (!existing) {
      const entry: AnnotationEntry = {
        id: annId,
        conceptKey: item.conceptKey,
        type: item.type,
        term: item.term,
        cn: item.cn,
        l1: item.l1,
        ...(item.l2Mechanism ? { l2Mechanism: item.l2Mechanism } : {}),
        ...(item.l2Context ? { l2Context: item.l2Context } : {}),
        ...(item.l2Analogy ? { l2Analogy: item.l2Analogy } : {}),
        ...(item.l2Counter ? { l2Counter: item.l2Counter } : {}),
        firstTurnId: block.id,
        ...(block.timestamp ? { firstTime: block.timestamp } : {}),
        ...(safeJumpId ? { jumpTurnId: safeJumpId, jumpTime: item.jumpTime } : {})
      };
      next.annotations[annId] = entry;
      conceptToAnnId.set(sig, annId);
    } else {
      // Upgrade missing L2 depth on an existing thin Pass 1 entry
      if (!existing.l2Mechanism && item.l2Mechanism) existing.l2Mechanism = item.l2Mechanism;
      if (!existing.l2Context && item.l2Context) existing.l2Context = item.l2Context;
      if (!existing.l2Analogy && item.l2Analogy) existing.l2Analogy = item.l2Analogy;
      if (!existing.l2Counter && item.l2Counter) existing.l2Counter = item.l2Counter;
      if (!existing.jumpTurnId && safeJumpId) {
        existing.jumpTurnId = safeJumpId;
        existing.jumpTime = item.jumpTime;
      }
    }
  }

  // 2. Inject additional high-value quotes (never nesting inside existing marks)
  const existingQuoteTexts = new Set(next.quotes.map((q) => q.text.toLowerCase()));
  let qSeq = 0;
  for (const q of patch.quotes) {
    if (existingQuoteTexts.has(q.exactSpan.toLowerCase())) continue;
    const block = blocksById.get(q.blockId);
    if (!block || q.paragraphIndex >= block.paragraphs.length) continue;

    let qid = `qe-${++qSeq}`;
    while (next.quotes.some((existing) => existing.id === qid)) qid = `qe-${++qSeq}`;

    const updated = injectSpanOutsideTokens(
      block.paragraphs[q.paragraphIndex],
      q.exactSpan,
      (matched) => `{{quote:${qid}|${matched}}}`
    );
    if (!updated) continue;

    block.paragraphs[q.paragraphIndex] = updated;
    existingQuoteTexts.add(q.exactSpan.toLowerCase());
    next.quotes.push({
      id: qid,
      text: q.exactSpan,
      zh: q.zh,
      speaker: q.speaker || block.speaker,
      motif: q.motif,
      occurrences: [{ turnId: block.id, time: block.timestamp, label: '核心金句' }]
    });
  }

  // 3. Merge newly discovered extensions (if their conceptKey resolved to an annotation)
  const existingExtKeys = new Set(next.extensions.map((ex) => `${ex.annId}:${ex.turnId}`));
  for (const ex of patch.extensions) {
    const annId =
      conceptToAnnId.get(`entity:${ex.conceptKey}`) ||
      conceptToAnnId.get(`term:${ex.conceptKey}`) ||
      conceptToAnnId.get(`note:${ex.conceptKey}`);
    if (!annId || !isValidBlock(ex.turnId)) continue;
    const sig = `${annId}:${ex.turnId}`;
    if (existingExtKeys.has(sig)) continue;
    existingExtKeys.add(sig);
    next.extensions.push({
      annId,
      kind: ex.kind,
      title: ex.title,
      turnId: ex.turnId,
      time: ex.time || blocksById.get(ex.turnId)?.timestamp,
      summary: ex.summary
    });
  }

  return { book: next, injectedCount };
}

function isSafeGlobalSurface(surface: string): { ok: boolean; caseSensitive: boolean } {
  const s = surface.trim();
  if (!s || /[{}|]/.test(s) || s.length > 100) return { ok: false, caseSensitive: false };
  // All-caps acronyms like ROIC, LTCM, COP, ETF (3+ letters): safe when matched case-sensitively
  if (/^[A-Z]{3,8}$/.test(s)) return { ok: true, caseSensitive: true };
  // Multi-word or hyphenated terms/entities (e.g. "distressed credit", "pod shop", "Silver Point")
  if (/[\s-]/.test(s) && s.length >= 5) return { ok: true, caseSensitive: false };
  // Unambiguous single-word domain terms/entities (e.g. "restructuring", "crowding", "Citadel")
  if (s.length >= 7) return { ok: true, caseSensitive: false };
  return { ok: false, caseSensitive: false };
}

function injectExactCaseSensitive(
  paragraph: string,
  exactSpan: string,
  wrap: (matchedText: string) => string
): string | null {
  const segments: { text: string; isToken: boolean }[] = [];
  let cursor = 0;
  for (const m of paragraph.matchAll(tokenPattern)) {
    const start = m.index!;
    if (start > cursor) segments.push({ text: paragraph.slice(cursor, start), isToken: false });
    segments.push({ text: m[0], isToken: true });
    cursor = start + m[0].length;
  }
  if (cursor < paragraph.length) segments.push({ text: paragraph.slice(cursor), isToken: false });

  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegex(exactSpan)})(?=$|[^\\p{L}\\p{N}])`, 'u');
  for (const seg of segments) {
    if (seg.isToken) continue;
    const m = re.exec(seg.text);
    if (m) {
      const startIdx = m.index + m[1].length;
      seg.text = seg.text.slice(0, startIdx) + wrap(m[2]) + seg.text.slice(startIdx + m[2].length);
      return segments.map((s) => s.text).join('');
    }
  }
  return null;
}

/**
 * Deterministic Global Term & Entity Backfill:
 * If the AI annotated a domain term or entity in a later paragraph/chapter (e.g. s7)
 * but missed an earlier or subsequent occurrence (e.g. s4-s5), deterministically attach
 * the existing {{ann:...}} tag outside existing tokens and recompute true firstTurnId/firstTime.
 */
export function backfillBookTerms(
  book: EbookItem,
  masteredKeys: string[] = []
): { book: EbookItem; backfilledCount: number } {
  const next = structuredClone(book);
  const mastered = new Set(masteredKeys);

  // Gather candidate (surface -> annId) pairs from existing term/entity annotations + their actual wrapped forms
  const surfaceCandidates: { annId: string; surface: string; caseSensitive: boolean }[] = [];
  const seenCandidate = new Set<string>();

  const addCandidate = (annId: string, surface: string) => {
    const trimmed = surface.trim();
    const check = isSafeGlobalSurface(trimmed);
    if (!check.ok) return;
    const dedupeKey = `${annId}::${check.caseSensitive ? trimmed : trimmed.toLowerCase()}`;
    if (seenCandidate.has(dedupeKey)) return;
    seenCandidate.add(dedupeKey);
    surfaceCandidates.push({ annId, surface: trimmed, caseSensitive: check.caseSensitive });
  };

  for (const [annId, entry] of Object.entries(next.annotations)) {
    if (entry.type !== 'term' && entry.type !== 'entity') continue;
    if (mastered.has(entry.conceptKey || annId)) continue;
    addCandidate(annId, entry.term);
  }

  for (const blk of next.chapters.flatMap((c) => c.blocks)) {
    for (const p of blk.paragraphs) {
      for (const [, kind, annId, label] of p.matchAll(tokenPattern)) {
        if (kind !== 'ann') continue;
        const entry = next.annotations[annId];
        if (!entry || (entry.type !== 'term' && entry.type !== 'entity')) continue;
        if (mastered.has(entry.conceptKey || annId)) continue;
        addCandidate(annId, label);
      }
    }
  }

  // Match longest phrases first so "beta neutrality constraints" wins over "beta neutrality"
  surfaceCandidates.sort((a, b) => b.surface.length - a.surface.length);

  let backfilledCount = 0;
  for (const blk of next.chapters.flatMap((c) => c.blocks)) {
    for (let pi = 0; pi < blk.paragraphs.length; pi++) {
      let para = blk.paragraphs[pi];
      const alreadyInPara = new Set<string>();
      for (const [, kind, annId] of para.matchAll(tokenPattern)) {
        if (kind === 'ann') alreadyInPara.add(annId);
      }

      for (const cand of surfaceCandidates) {
        if (alreadyInPara.has(cand.annId)) continue;
        const updated = cand.caseSensitive
          ? injectExactCaseSensitive(para, cand.surface, (m) => `{{ann:${cand.annId}|${m}}}`)
          : injectSpanOutsideTokens(para, cand.surface, (m) => `{{ann:${cand.annId}|${m}}}`);
        if (updated) {
          para = updated;
          alreadyInPara.add(cand.annId);
          backfilledCount++;
        }
      }
      blk.paragraphs[pi] = para;
    }
  }

  // Recompute true firstTurnId / firstTime in reading order after backfill
  const firstSeen = new Set<string>();
  for (const blk of next.chapters.flatMap((c) => c.blocks)) {
    for (const p of blk.paragraphs) {
      for (const [, kind, annId] of p.matchAll(tokenPattern)) {
        if (kind === 'ann' && next.annotations[annId] && !firstSeen.has(annId)) {
          firstSeen.add(annId);
          next.annotations[annId].firstTurnId = blk.id;
          if (blk.timestamp) next.annotations[annId].firstTime = blk.timestamp;
        }
      }
    }
  }

  return { book: next, backfilledCount };
}
