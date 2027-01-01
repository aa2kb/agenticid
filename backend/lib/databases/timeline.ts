/**
 * The shared timeline of a row: comments and activity in one list, with counts for All / Comments / Activity. Activity
 * is written by the service in the same D1 transaction as the change and never edited. A comment keeps its author and
 * time; its author edits it, its author or an Owner removes it (the text disappears, an activity entry says who).
 */
import { ApiProblem } from "../api/problem";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { activityInsert } from "./activity-insert";
import { cleanComment } from "./clean-comment";
import { findComment } from "./find-comment";
import type { ApiComment } from "./find-comment";
import { findRowRef } from "./find-row-ref";
import { openCatalog } from "./open-catalog";
import { openDatabase } from "./open-database";
import { ready } from "./ready";
import { recordEvent } from "./record-event";
import { requireRole } from "./require-role";
import { runStatements } from "./run-statements";
import { timelinePage } from "./timeline-page";
import type { TimelinePage, TimelineQuery } from "./timeline-page";

/** The comments and the activity of one row, oldest first. Archived rows keep theirs. */
export async function timeline(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
  query: TimelineQuery = {},
): Promise<TimelinePage> {
  const { catalog, source } = await openCatalog(who, databaseId);
  activeTable(catalog, tableKey);
  const refId = await findRowRef(source, tableKey, rowId);
  return timelinePage(source, refId, query);
}

/** Changes the text of a comment. Only its author may. */
export async function editComment(
  who: Who,
  databaseId: string,
  commentId: string,
  input: { body: string },
): Promise<ApiComment> {
  const opened = await openDatabase(who, databaseId);
  requireRole(opened.role, "commenter", "Editing a comment");
  const source = await ready(opened);
  const { comment, refId } = await findComment(source, commentId);
  if (comment.author !== who.agentId) {
    throw new ApiProblem(403, "forbidden", "Only the author can edit a comment");
  }
  const body = cleanComment(input.body);
  const at = Date.now();
  const changes = [{ comment: commentId }];
  await runStatements(source, [
    {
      sql: `UPDATE "record_timeline" SET "body" = ?, "edited_at" = ? WHERE "id" = ? AND "kind" = 'comment' AND "removed_at" IS NULL`,
      params: [body, at, commentId],
    },
    activityInsert(who, { refId, action: "comment.edited", changes, at }),
  ]);
  const { rowId: recordId, tableKey } = comment;
  await recordEvent(who, { databaseId, action: "comment.edited", tableKey, recordId });
  return { ...comment, body, editedAt: at };
}
