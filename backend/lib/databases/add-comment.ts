import { newId } from "../ids";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { cleanComment } from "./clean-comment";
import type { ApiComment } from "./find-comment";
import { findRowRef } from "./find-row-ref";
import { loadCatalog } from "./load-catalog";
import { openDatabase } from "./open-database";
import { ready } from "./ready";
import { recordEvent } from "./record-event";
import { requireRole } from "./require-role";
import { runStatements } from "./run-statements";
import type { RowTarget } from "./targets";

/** Adds a comment to a row's timeline. Takes the Commenter role. */
export async function addComment(
  who: Who,
  { databaseId, row: rowId, table: tableKey }: RowTarget,
  input: { body: string },
): Promise<ApiComment> {
  const opened = await openDatabase(who, databaseId);
  requireRole(opened.role, "commenter", "Commenting");
  const source = await ready(opened);
  activeTable(await loadCatalog(source), tableKey);
  const refId = await findRowRef(source, tableKey, rowId);
  const body = cleanComment(input.body);
  const id = newId("cm");
  const createdAt = Date.now();
  await runStatements(source, [
    {
      sql: `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "created_at") VALUES (?, ?, 'comment', 'comment', 'agent', ?, ?, ?)`,
      params: [id, refId, who.agentId, body, createdAt],
    },
  ]);
  await recordEvent(who, { databaseId, action: "comment.added", tableKey, recordId: rowId });
  return { id, tableKey, rowId, author: who.agentId, body, createdAt, editedAt: null };
}
