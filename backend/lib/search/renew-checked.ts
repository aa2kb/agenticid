import { searchIndexes } from "@schema";
import { and, eq, or } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import type { IndexRow } from "./index-row";

/**
 * Renew the interval even if the definition stayed identical. A concurrent layout change
 * invalidates updatedAt and must win over a check that started before it.
 */
export async function renewChecked(
  workspaceId: string,
  rows: IndexRow[],
  checked: Date,
): Promise<void> {
  if (readOnly() || rows.length === 0) return;
  const unchanged = rows.map((row) =>
    and(
      eq(searchIndexes.id, row.id),
      eq(searchIndexes.signature, row.signature),
      eq(searchIndexes.updatedAt, row.updatedAt),
    ),
  );
  await db
    .update(searchIndexes)
    .set({ updatedAt: checked })
    .where(and(eq(searchIndexes.workspaceId, workspaceId), or(...unchanged)));
}
