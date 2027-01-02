import { z } from "@hono/zod-openapi";

import { LIMITS } from "@/lib/databases/limits";

export const timelineQuery = z.object({
  filter: z.enum(["all", "comments", "activity"]).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.pageMax).optional(),
  cursor: z.string().optional(),
});

const commentEntry = z.object({
  id: z.string(),
  kind: z.literal("comment"),
  author: z.string(),
  body: z.string(),
  createdAt: z.number(),
  editedAt: z.number().nullable(),
});
const activityEntry = z.object({
  id: z.string(),
  kind: z.literal("activity"),
  action: z.string(),
  actor: z.string(),
  createdAt: z.number(),
  changes: z.array(z.unknown()),
});
export const timelineSchema = z
  .object({
    entries: z.array(z.union([commentEntry, activityEntry])),
    counts: z.object({ all: z.number(), comments: z.number(), activity: z.number() }),
    next: z.string().nullable(),
  })
  .openapi("DatabaseTimeline");

export const commentSchema = z
  .object({
    id: z.string(),
    tableKey: z.string(),
    rowId: z.string(),
    author: z.string(),
    body: z.string(),
    createdAt: z.number(),
    editedAt: z.number().nullable(),
  })
  .openapi("DatabaseComment");
export const commentInput = z
  .strictObject({ body: z.string().min(1).max(LIMITS.commentMax) })
  .openapi("DatabaseCommentInput");
