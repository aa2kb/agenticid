import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { activityInsert } from "./activity-insert";
import { cleanComment } from "./clean-comment";
import { findComment } from "./find-comment";
import type { ApiComment } from "./find-comment";
import { openDatabase } from "./open-database";
import { ready } from "./ready";
import { recordEvent } from "./record-event";
import { requireRole } from "./require-role";
import { runStatements } from "./run-statements";

const SET_BODY = `UPDATE "record_timeline" SET "body" = ?, "edited_at" = ? WHERE "id" = ? AND "kind" = 'comment' AND "removed_at" IS NULL`;

/** Changes the text of a comment. Only its author may. */
export async function editComment(
  who: Who,
  { databaseId, commentId }: { databaseId: string; commentId: string },
  input: { body: string },
): Promise<ApiComment> {
  const opened = await openDatabase(who, databaseId);
  requireRole(opened.role, "commenter", "Editing a comment");
  const source = await ready(opened);
  const { comment, refId } = await findComment(source, commentId);
  if (comment.author !== who.agentId) {
    throw new ApiProblemError(403, "forbidden", "Only the author can edit a comment");
  }
  const body = cleanComment(input.body);
  const at = Date.now();
  const changes = [{ comment: commentId }];
  await runStatements(source, [
    { sql: SET_BODY, params: [body, at, commentId] },
    activityInsert(who, { refId, action: "comment.edited", changes, at }),
  ]);
  const { rowId: recordId, tableKey } = comment;
  await recordEvent(who, { databaseId, action: "comment.edited", tableKey, recordId });
  return { ...comment, body, editedAt: at };
}
