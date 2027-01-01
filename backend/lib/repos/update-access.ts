import { repoGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { Access } from "./access-entry";
import { changeRecord } from "./change-record";
import { findGrant } from "./find-grant";
import type { GrantRole, Who } from "./model";
import { namedAccess } from "./named-access";
import { ownerOnly } from "./owner-only";
import { savedAccess } from "./saved-access";

/** Changes one grant between Read and Write. */
export async function updateAccess(
  who: Who,
  target: { repoId: string; grantId: string },
  role: GrantRole,
): Promise<Access> {
  const { repo } = await ownerOnly(who, target.repoId);
  const grant = await findGrant(repo, target.grantId);
  if (grant.role === role) return namedAccess(grant);
  const subject = { type: grant.subjectType, id: grant.subjectId };
  const event = { repoId: repo.id, action: "repo.access_changed", subject, detail: role } as const;
  const now = new Date();
  await atomic([
    db
      .update(repoGrants)
      .set({ role, updatedAt: now })
      .where(and(eq(repoGrants.workspaceId, who.workspaceId), eq(repoGrants.id, grant.id))),
    ...changeRecord(who, event, now),
  ]);
  return savedAccess(repo, (row) => row.id === grant.id);
}
