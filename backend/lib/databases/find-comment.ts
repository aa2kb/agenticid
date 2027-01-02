import { z } from "zod";

import { notFound } from "../api/not-found";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";

export type ApiComment = {
  id: string;
  tableKey: string;
  rowId: string;
  author: string;
  body: string;
  createdAt: number;
  editedAt: number | null;
};
/** `refId`: the record reference of the row it belongs to. */
type FoundComment = { comment: ApiComment; refId: string };

const commentRow = z.object({
  id: z.string(),
  record_ref_id: z.string(),
  table_key: z.string(),
  row_id: z.string(),
  actor_id: z.string(),
  body: z.string(),
  created_at: z.number(),
  edited_at: z.number().nullable(),
  removed_at: z.number().nullable(),
});

/** One comment with the row it belongs to; the 404 when it does not exist or was removed. */
export async function findComment(source: Ready, commentId: string): Promise<FoundComment> {
  const sql = `SELECT t.*, f."table_key" AS table_key, f."row_id" AS row_id FROM "record_timeline" t JOIN "record_refs" f ON f."id" = t."record_ref_id" WHERE t."id" = ? AND t."kind" = 'comment'`;
  const [found] = await runStatements(source, [{ sql, params: [commentId] }]);
  const row = found?.[0];
  if (!row) throw notFound();
  const stored = commentRow.parse(row);
  if (stored.removed_at !== null) throw notFound();
  const comment = {
    id: stored.id,
    tableKey: stored.table_key,
    rowId: stored.row_id,
    author: stored.actor_id,
    body: stored.body,
    createdAt: stored.created_at,
    editedAt: stored.edited_at,
  };
  return { comment, refId: stored.record_ref_id };
}
