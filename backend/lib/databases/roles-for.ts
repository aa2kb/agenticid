import { databaseGrants } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { atLeast } from "./access";
import type { DatabaseRow, Role, Who } from "./access";
import { grantApplies } from "./grant-applies";

/** The role this caller has on each of these databases (direct and team grants coexist; the highest applies). */
export async function rolesFor(
  who: Who,
  rows: readonly Pick<DatabaseRow, "id">[],
): Promise<Map<string, Role>> {
  const roles = new Map<string, Role>();
  if (rows.length === 0) return roles;
  const ids = rows.map((row) => row.id);
  const grants = await db
    .select({ databaseId: databaseGrants.databaseId, role: databaseGrants.role })
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.workspaceId, who.workspaceId),
        inArray(databaseGrants.databaseId, ids),
        grantApplies(who),
      ),
    );
  for (const { databaseId, role } of grants) {
    const known = roles.get(databaseId);
    if (!known || atLeast(role, known)) roles.set(databaseId, role);
  }
  return roles;
}
