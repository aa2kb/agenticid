import { repoGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { changeRecord } from "./change-record";
import { findGrant } from "./find-grant";
import type { Who } from "./model";
import { ownerOnly } from "./owner-only";

/** Removes one grant. Access from another grant, such as through a team, stays. */
export async function removeAccess(
  who: Who,
  repoId: string,
  grantId: string,
): Promise<{ id: string; revoked: true }> {
  const { repo } = await ownerOnly(who, repoId);
  const grant = await findGrant(repo, grantId);
  const subject = { type: grant.subjectType, id: grant.subjectId };
  await atomic([
    db
      .delete(repoGrants)
      .where(and(eq(repoGrants.workspaceId, who.workspaceId), eq(repoGrants.id, grant.id))),
    ...changeRecord(who, { repoId: repo.id, action: "repo.access_removed", subject }, new Date()),
  ]);
  return { id: grant.id, revoked: true };
}
