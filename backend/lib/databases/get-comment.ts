import type { Who } from "./access";
import { findComment } from "./find-comment";
import type { ApiComment } from "./find-comment";
import { openDatabase } from "./open-database";
import { ready } from "./ready";

/** One comment of a row, for anyone who may see the database. */
export async function getComment(
  who: Who,
  databaseId: string,
  commentId: string,
): Promise<ApiComment> {
  const source = await ready(await openDatabase(who, databaseId));
  const { comment } = await findComment(source, commentId);
  return comment;
}
