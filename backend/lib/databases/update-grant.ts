import { databaseGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Role, Who } from "./access";
import { checkLastOwner } from "./check-last-owner";
import { checkRole } from "./check-role";
import { findGrant } from "./find-grant";
import { getGrant } from "./get-grant";
import type { GrantInfo, GrantTarget } from "./grant-info";
import { openSharing } from "./open-sharing";
import { saveAccess } from "./save-access";

/** Changes the role of a grant. Only an Owner may, and one Owner always stays. */
export async function updateGrant(
  who: Who,
  target: GrantTarget,
  { role }: { role: Role },
): Promise<GrantInfo> {
  const database = await openSharing(who, target.databaseId);
  checkRole(role);
  const grant = await findGrant(database, target.grant);
  if (role !== "owner") await checkLastOwner(grant);
  const at = new Date();
  await saveAccess(who, {
    databaseId: database.id,
    write: db
      .update(databaseGrants)
      .set({ role, grantedByAgentId: who.agentId, updatedAt: at })
      .where(and(eq(databaseGrants.workspaceId, who.workspaceId), eq(databaseGrants.id, grant.id))),
    audit: "database.access_changed",
    action: "database.access_changed",
    detail: `${grant.subjectType}:${grant.subjectId}:${role}`,
    at,
  });
  return getGrant(who, target);
}
