/**
 * A table's index reads the text columns it was created with. When a database's layout changes, the next search re-reads the
 * catalog (renew-checked.ts throttles that by the index's last change) and gives the instance its new query. Row changes need nothing
 * here: a connected source is read by Cloudflare's own sync jobs.
 */
import { searchIndexes } from "@schema";
import { and, eq, like } from "void/db";

import { db } from "@/server/database";

import { logFailure } from "../log-failure";
import { searchBackend } from "./backend";

const LAYOUT_ACTIONS = /^(field|table)\./;

/** Lets the next search read a table's catalog again after its fields or its database's tables changed. Never fails the change itself. */
export async function searchLayoutChanged(
  workspaceId: string,
  event: { databaseId: string; action: string },
): Promise<void> {
  try {
    if (!LAYOUT_ACTIONS.test(event.action)) return;
    const { connected } = await searchBackend(workspaceId);
    if (!connected) return;
    await db
      .update(searchIndexes)
      .set({ updatedAt: new Date(0) })
      .where(
        and(
          eq(searchIndexes.workspaceId, workspaceId),
          eq(searchIndexes.kind, "table"),
          like(searchIndexes.sourceId, `${event.databaseId}/%`),
        ),
      );
  } catch (error) {
    logFailure("Search could not note a change", "error")(error);
  }
}
