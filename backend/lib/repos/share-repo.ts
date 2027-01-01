/**
 * Sharing a repository: the owner gives Read or Write to one agent, one agent team (All Agents or an active team) or one
 * person of the workspace, and changes or removes it. Changes apply from the next request, native Git included: database
 * triggers revoke every Git token that then exceeds its owner's access.
 */
import { repoGrants } from "@schema";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { newId } from "../ids";
import type { Access } from "./access-entry";
import { changeRecord } from "./change-record";
import { checkSubject } from "./check-subject";
import { grantRows } from "./grant-rows";
import type { GrantRole, GrantRow, Subject, Who } from "./model";
import { namedAccess } from "./named-access";
import { ownerOnly } from "./owner-only";
import { savedAccess } from "./saved-access";

type ShareInput = { subjectType: Subject["type"]; subjectId: string; role: GrantRole };

/** Gives a role to an agent, team or person, or changes the role it already has. */
export async function shareRepo(who: Who, repoId: string, input: ShareInput): Promise<Access> {
  const { subjectType, subjectId, role } = input;
  const { repo } = await ownerOnly(who, repoId);
  const subject = { type: subjectType, id: subjectId };
  await checkSubject(who, repo, subject);
  const isSame = (grant: GrantRow): boolean =>
    grant.subjectType === subjectType && grant.subjectId === subjectId;
  const grants = await grantRows(repo);
  const existing = grants.find((grant) => isSame(grant));
  if (existing?.role === role) return namedAccess(existing);
  const now = new Date();
  const action = existing ? "repo.access_changed" : "repo.shared";
  await atomic([
    db
      .insert(repoGrants)
      .values({
        id: newId("rg"),
        workspaceId: who.workspaceId,
        repoId: repo.id,
        subjectType,
        subjectId,
        role,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [repoGrants.repoId, repoGrants.subjectType, repoGrants.subjectId],
        set: { role, updatedAt: now },
      }),
    ...changeRecord(who, { repoId: repo.id, action, subject, detail: role }, now),
  ]);
  return savedAccess(repo, isSame);
}
