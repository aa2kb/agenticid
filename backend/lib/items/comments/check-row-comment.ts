import { notFound } from "../../api/not-found";
import type { Who } from "../../databases/access";
import { getComment } from "../../databases/get-comment";
import type { RowPlace } from "../row-place";

/** The 404 for a comment that is not in the own timeline of the row that the link names. */
export async function checkRowComment(who: Who, row: RowPlace, commentId: string): Promise<void> {
  const { tableKey, rowId } = await getComment(who, row.databaseId, commentId);
  if (tableKey !== row.tableKey || rowId !== row.rowId) throw notFound();
}
