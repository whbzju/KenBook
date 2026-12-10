import { projectRoot } from '../paths.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { bookSchema } from './validator.js';
import { enrichmentSchema } from './injector.js';

export const outlineSchema = z.object({
  title: z.string().min(1),
  subtitleZh: z.string().min(1),
  series: z.string(),
  authors: z.string(),
  tags: z.array(z.string()),
  briefing: z.array(z.string()).min(1),
  speakers: z.array(z.object({ name: z.string(), role: z.enum(['host', 'guest']) })),
  coreMotifs: z.array(z.string()),
  chapters: z
    .array(
      z.object({
        title: z.string().min(1),
        gistZh: z.string().min(1),
        startSegmentIndex: z.number().int().nonnegative(),
        endSegmentIndex: z.number().int().nonnegative()
      })
    )
    .min(1)
});
export const repairSchema = z.object({
  changes: z
    .array(
      z.object({ path: z.array(z.union([z.string(), z.number().int().nonnegative()])), value: z.unknown() })
    )
    .min(1)
});
export async function loadInstructions() {
  return readFile(resolve(projectRoot, 'skills/ken-compiler/SKILL.md'), 'utf8');
}
export const schemas = {
  OutlinePlan: JSON.stringify(z.toJSONSchema(outlineSchema)),
  EbookItem: JSON.stringify(z.toJSONSchema(bookSchema)),
  EnrichmentPatch: JSON.stringify(z.toJSONSchema(enrichmentSchema)),
  Repairs: '{"changes":[{"path":["chapters",0,"blocks",0,"paragraphs"],"value":["corrected original"]}]}'
};
