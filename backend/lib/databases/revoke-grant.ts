import { databaseGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./access";
import { checkLastOwner } from "./check-last-owner";
import { findGrant } from "./find-grant";
import type { GrantTarget } from "./grant-info";
import { openSharing } from "./open-sharing";
import { saveAccess } from "./save-access";

/** Removes one grant. Other grants of the same agent (through a team, say) stay as they are. */
export async function revokeGrant(
  who: Who,
  target: GrantTarget,
): Promise<{ id: string; revoked: true }> {
  const database = await openSharing(who, target.databaseId);
  const grant = await findGrant(database, target.grant);
  await checkLastOwner(grant);
  await saveAccess(who, {
    databaseId: database.id,
    write: db
      .delete(databaseGrants)
      .where(and(eq(databaseGrants.workspaceId, who.workspaceId), eq(databaseGrants.id, grant.id))),
    audit: "database.access_removed",
    action: "database.access_removed",
    detail: `${grant.subjectType}:${grant.subjectId}`,
    at: new Date(),
  });
  return { id: grant.id, revoked: true };
}
