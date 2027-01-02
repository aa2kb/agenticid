import { driveGrants } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { atLeast } from "./access";
import type { DriveRow, Role, Who } from "./access";
import { grantApplies } from "./grant-applies";

/** The role this agent has on each of these drives (direct and team grants coexist; the highest applies). */
export async function rolesFor(who: Who, rows: readonly DriveRow[]): Promise<Map<string, Role>> {
  const own = rows.filter((drive) => drive.ownerAgentId === who.agentId);
  const roles = new Map<string, Role>(own.map((drive) => [drive.id, "owner"]));
  const shared = rows.filter((drive) => drive.kind === "shared" && !roles.has(drive.id));
  if (shared.length === 0) return roles;
  const ids = shared.map((drive) => drive.id);
  const grants = await db
    .select({ driveId: driveGrants.driveId, role: driveGrants.role })
    .from(driveGrants)
    .where(
      and(
        eq(driveGrants.workspaceId, who.workspaceId),
        inArray(driveGrants.driveId, ids),
        grantApplies(who),
      ),
    );
  for (const { driveId, role } of grants) {
    const known = roles.get(driveId);
    if (!known || atLeast(role, known)) roles.set(driveId, role);
  }
  return roles;
}
