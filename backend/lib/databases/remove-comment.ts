import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { Who } from "./access";
import { activityInsert } from "./activity-insert";
import { findComment } from "./find-comment";
import { openDatabase } from "./open-database";
import { ready } from "./ready";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";

/** The author removes their own comment; an Owner can remove any (moderation). */
export async function removeComment(
  who: Who,
  databaseId: string,
  commentId: string,
): Promise<{ id: string; removed: true }> {
  const opened = await openDatabase(who, databaseId);
  const source = await ready(opened);
  const { comment, refId } = await findComment(source, commentId);
  const { author, rowId: recordId, tableKey } = comment;
  const isOwn = author === who.agentId && can.comment(opened.role);
  if (!isOwn && !can.manage(opened.role)) {
    throw new ApiProblemError(403, "forbidden", "Only the author or an Owner can remove a comment");
  }
  const at = Date.now();
  const changes = [{ comment: commentId, author }];
  await runStatements(source, [
    {
      sql: `UPDATE "record_timeline" SET "removed_at" = ?, "removed_by" = ? WHERE "id" = ? AND "kind" = 'comment' AND "removed_at" IS NULL`,
      params: [at, who.agentId, commentId],
    },
    activityInsert(who, { refId, action: "comment.removed", changes, at }),
  ]);
  await recordEvent(who, { databaseId, action: "comment.removed", tableKey, recordId });
  return { id: commentId, removed: true };
}
