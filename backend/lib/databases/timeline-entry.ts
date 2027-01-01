import { z } from "zod";

import type { Row } from "./store";

export type TimelineEntry =
  | {
      id: string;
      kind: "comment";
      author: string;
      body: string;
      createdAt: number;
      editedAt: number | null;
    }
  | {
      id: string;
      kind: "activity";
      action: string;
      actor: string;
      createdAt: number;
      changes: unknown[];
    };

const commentRow = z.object({
  kind: z.literal("comment"),
  id: z.string(),
  actor_id: z.string(),
  body: z.string(),
  created_at: z.number(),
  edited_at: z.number().nullable(),
});
const activityRow = z.object({
  kind: z.literal("activity"),
  id: z.string(),
  action: z.string(),
  actor_id: z.string(),
  created_at: z.number(),
  changes_json: z.string(),
});
const entryRow = z.discriminatedUnion("kind", [commentRow, activityRow]);

/** A comment or an activity entry as the API shows it. */
export function timelineEntry(row: Row): TimelineEntry {
  const stored = entryRow.parse(row);
  const { id } = stored;
  const createdAt = stored.created_at;
  if (stored.kind === "activity") {
    const changes = z.array(z.unknown()).parse(JSON.parse(stored.changes_json));
    return {
      id,
      kind: "activity",
      action: stored.action,
      actor: stored.actor_id,
      createdAt,
      changes,
    };
  }
  const { actor_id: author, body, edited_at: editedAt } = stored;
  return { id, kind: "comment", author, body, createdAt, editedAt };
}
