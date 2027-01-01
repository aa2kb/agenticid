import { searchIndexes } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { IndexRow } from "./index-row";

/**
 * The indexes a search may use. One that Cloudflare has not finished its first sync of is included: its source is answered by the
 * built-in matcher until then, so turning search on never shows an empty result.
 */
export async function indexRegistry(workspaceId: string): Promise<IndexRow[]> {
  return db
    .select()
    .from(searchIndexes)
    .where(
      and(
        eq(searchIndexes.workspaceId, workspaceId),
        inArray(searchIndexes.status, ["ready", "building", "pending"]),
      ),
    );
}
