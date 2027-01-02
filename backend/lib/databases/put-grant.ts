import { databaseGrants } from "@schema";
import type { SQLWrapper } from "drizzle-orm";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import type { DatabaseRow, Who } from "./access";
import { checkRole } from "./check-role";
import { checkSubject } from "./check-subject";
import type { GrantInfo, GrantInput } from "./grant-info";
import { loadGrants } from "./load-grants";
import { openSharing } from "./open-sharing";
import { presentGrants } from "./present-grants";
import { saveAccess } from "./save-access";

async function hasGrant(databaseId: string, input: GrantInput): Promise<boolean> {
  const isSame = and(
    eq(databaseGrants.databaseId, databaseId),
    eq(databaseGrants.subjectType, input.subjectType),
    eq(databaseGrants.subjectId, input.subjectId),
  );
  return (await db.$count(databaseGrants, isSame)) > 0;
}

function grantUpsert(
  { agentId }: Who,
  { id: databaseId, workspaceId }: DatabaseRow,
  { at, ...input }: GrantInput & { at: Date },
): SQLWrapper {
  const { role, subjectId, subjectType } = input;
  const given = { role, grantedByAgentId: agentId, updatedAt: at };
  return db
    .insert(databaseGrants)
    .values({
      id: newId("dg"),
      workspaceId,
      databaseId,
      subjectType,
      subjectId,
      createdAt: at,
      ...given,
    })
    .onConflictDoUpdate({
      target: [databaseGrants.databaseId, databaseGrants.subjectType, databaseGrants.subjectId],
      set: given,
    });
}

/** Gives a role to an agent, a team, a person or the workspace, or changes the role it already has. */
export async function putGrant(
  who: Who,
  databaseId: string,
  input: GrantInput,
): Promise<GrantInfo> {
  const database = await openSharing(who, databaseId);
  checkRole(input.role);
  await checkSubject(who, input);
  const { role, subjectId, subjectType } = input;
  const at = new Date();
  const isChange = await hasGrant(database.id, input);
  await saveAccess(who, {
    databaseId: database.id,
    write: grantUpsert(who, database, { ...input, at }),
    audit: isChange ? "database.access_changed" : "database.access_granted",
    action: isChange ? "database.access_changed" : "database.shared",
    detail: `${subjectType}:${subjectId}:${role}`,
    at,
  });
  const grants = await presentGrants(who, await loadGrants(database));
  const saved = grants.find(
    ({ subject }) => subject.type === subjectType && subject.id === subjectId,
  );
  if (saved) return saved;
  throw new ApiProblemError(409, "conflict", "Access changed while you were saving. Try again");
}
