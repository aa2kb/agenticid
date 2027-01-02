import { driveGrants } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import type { DriveRow, Who } from "./access";
import { checkSubject } from "./check-subject";
import { driveAudit } from "./drive-audit";
import type { GrantInfo, GrantInput } from "./grant-info";
import { listGrants } from "./list-grants";
import { openSharing } from "./open-sharing";

function grantUpsert(
  { agentId }: Who,
  { id: driveId, workspaceId }: DriveRow,
  { createdAt, role, subjectId, subjectType }: GrantInput & { createdAt: Date },
): SQLWrapper {
  const given = { role, grantedByAgentId: agentId };
  return db
    .insert(driveGrants)
    .values({
      id: newId("gr"),
      workspaceId,
      driveId,
      subjectType,
      subjectId,
      createdAt,
      ...given,
    })
    .onConflictDoUpdate({
      target: [driveGrants.driveId, driveGrants.subjectType, driveGrants.subjectId],
      set: given,
    });
}

/** Gives one agent or one team Viewer or Editor access to the whole drive, or changes the role it already has. */
export async function putGrant(who: Who, driveId: string, input: GrantInput): Promise<GrantInfo> {
  const drive = await openSharing(who, driveId);
  await checkSubject(who, drive, input);
  const now = new Date();
  await atomic([
    grantUpsert(who, drive, { ...input, createdAt: now }),
    driveAudit(who, "drive.access_granted", { driveId: drive.id, at: now }),
  ]);
  const { grants } = await listGrants(who, drive.id);
  const saved = grants.find(
    ({ subject }) => subject.type === input.subjectType && subject.id === input.subjectId,
  );
  if (saved) return saved;
  throw new ApiProblemError(409, "conflict", "Access changed while you were saving. Try again");
}
