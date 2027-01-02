import { driveGrants, drives } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { isActiveAgent } from "../databases/is-active-agent";
import { newId } from "../ids";
import type { DriveRow, Who } from "./access";
import type { DriveInfo } from "./describe-drives";
import { driveAudit } from "./drive-audit";
import { driveInfo } from "./drive-info";
import { openSharing } from "./open-sharing";

type Transfer = { drive: DriveRow; newOwnerId: string; at: Date };

async function checkNewOwner(who: Who, newOwnerId: string): Promise<void> {
  if (newOwnerId === who.agentId) {
    throw new ApiProblemError(409, "already_owner", "You already own this drive");
  }
  if (await isActiveAgent(who, newOwnerId)) return;
  const message = "Pick an active agent of this workspace. A team cannot own a drive";
  throw new ApiProblemError(422, "invalid_owner", message);
}

const changeOwner = ({ agentId, workspaceId }: Who, transfer: Transfer): SQLWrapper =>
  db
    .update(drives)
    .set({ ownerAgentId: transfer.newOwnerId, updatedAt: transfer.at })
    .where(
      and(
        eq(drives.workspaceId, workspaceId),
        eq(drives.id, transfer.drive.id),
        eq(drives.kind, "shared"),
        eq(drives.ownerAgentId, agentId),
      ),
    );

const dropGrantOfNewOwner = ({ workspaceId }: Who, { drive, newOwnerId }: Transfer): SQLWrapper =>
  db
    .delete(driveGrants)
    .where(
      and(
        eq(driveGrants.workspaceId, workspaceId),
        eq(driveGrants.driveId, drive.id),
        eq(driveGrants.subjectType, "agent"),
        eq(driveGrants.subjectId, newOwnerId),
      ),
    );

const keepAsEditor = ({ agentId, workspaceId }: Who, { at, drive }: Transfer): SQLWrapper =>
  db.insert(driveGrants).values({
    id: newId("gr"),
    workspaceId,
    driveId: drive.id,
    subjectType: "agent",
    subjectId: agentId,
    role: "editor",
    grantedByAgentId: agentId,
    createdAt: at,
  });

/**
 * Hands the drive to another agent of the workspace in one transaction: the owner changes, the new owner's own grant
 * is dropped (the owner is never a grant), and the previous owner becomes Editor. Nothing in storage changes. If
 * someone else changed the owner at the same moment, the old owner's Editor grant (or the trigger that keeps the owner
 * out of the grants) makes the whole transaction fail, and the answer is 409.
 */
export async function transferOwnership(
  who: Who,
  driveId: string,
  newOwnerId: string,
): Promise<DriveInfo> {
  const drive = await openSharing(who, driveId);
  await checkNewOwner(who, newOwnerId);
  const transfer = { drive, newOwnerId, at: new Date() };
  try {
    await atomic([
      changeOwner(who, transfer),
      dropGrantOfNewOwner(who, transfer),
      keepAsEditor(who, transfer),
      driveAudit(who, "drive.ownership_transferred", { driveId: drive.id, at: transfer.at }),
    ]);
  } catch {
    const message = "The owner changed while you were transferring. Reload and try again";
    throw new ApiProblemError(409, "ownership_changed", message);
  }
  return driveInfo(who, drive.id);
}
