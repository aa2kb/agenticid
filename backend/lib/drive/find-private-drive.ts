import { drives } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { DriveRow, Who } from "./access";

/** The agent's private drive, when it has one already. */
export async function findPrivateDrive(who: Who): Promise<DriveRow | undefined> {
  const isMine = and(
    eq(drives.workspaceId, who.workspaceId),
    eq(drives.ownerAgentId, who.agentId),
    eq(drives.kind, "private"),
  );
  const [found] = await db.select().from(drives).where(isMine).limit(1);
  return found;
}
