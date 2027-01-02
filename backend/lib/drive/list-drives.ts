import { driveGrants, drives } from "@schema";
import { and, asc, eq, inArray, or } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import type { DriveRow, Who } from "./access";
import { describeDrives } from "./describe-drives";
import type { DriveInfo } from "./describe-drives";
import { findPrivateDrive } from "./find-private-drive";
import { grantApplies } from "./grant-applies";
import { privateDrive } from "./private-drive";

async function loadSharedDrives(who: Who): Promise<DriveRow[]> {
  const { agentId, workspaceId } = who;
  const granted = db
    .select({ id: driveGrants.driveId })
    .from(driveGrants)
    .where(and(eq(driveGrants.workspaceId, workspaceId), grantApplies(who)));
  const isOpen = or(eq(drives.ownerAgentId, agentId), inArray(drives.id, granted));
  return db
    .select()
    .from(drives)
    .where(and(eq(drives.workspaceId, workspaceId), eq(drives.kind, "shared"), isOpen))
    .orderBy(asc(drives.name), asc(drives.id));
}

/** My Drive first, then every Shared Drive the agent owns or was given access to. */
export async function listDrives(who: Who): Promise<DriveInfo[]> {
  // While the service is read-only, a first visit must not create My Drive.
  const mine = readOnly() ? await findPrivateDrive(who) : await privateDrive(who);
  const shared = await loadSharedDrives(who);
  return describeDrives(who, mine ? [mine, ...shared] : shared);
}
