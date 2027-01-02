import { z } from "zod";

const MAX_OFFSET = 1_000_000;
const MAX_TEXT = 200;
const text = z.string().min(1).max(MAX_TEXT).optional();

/** What a console screen may ask for: one section, and where in it. */
export const partInput = z.object({
  part: z.enum([
    "directory",
    "org",
    "agent",
    "reports",
    "people",
    "keys",
    "counts",
    "days",
    "total",
    "storage",
    "busiest",
    "activity",
    "domain",
    "audit",
    "message",
  ]),
  offset: z.coerce.number().int().min(0).max(MAX_OFFSET).default(0),
  slug: text,
  message: text,
});

export type PartInput = z.infer<typeof partInput>;
export type Part = PartInput["part"];
/** Rows of each section that loads in pages. */
export const PART_PAGE_SIZE = 25;
