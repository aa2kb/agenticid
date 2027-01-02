import { driveGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { notFound } from "../api/not-found";
import type { Who } from "./access";
import { driveAudit } from "./drive-audit";
import type { GrantTarget } from "./grant-info";
import { openSharing } from "./open-sharing";

/** Removes one grant. Other grants of the same agent (through a team, say) stay as they are. */
export async function removeGrant(who: Who, { driveId, grantId }: GrantTarget): Promise<void> {
  const drive = await openSharing(who, driveId);
  const isIt = and(
    eq(driveGrants.workspaceId, who.workspaceId),
    eq(driveGrants.driveId, drive.id),
    eq(driveGrants.id, grantId),
  );
  if ((await db.$count(driveGrants, isIt)) === 0) throw notFound();
  await atomic([
    db.delete(driveGrants).where(isIt),
    driveAudit(who, "drive.access_removed", { driveId: drive.id, at: new Date() }),
  ]);
}
