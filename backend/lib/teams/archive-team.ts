import { agentTeamInvitations, agentTeams } from "@schema";
import { and, count, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { Caller } from "./caller";
import { driveGrantWarnings } from "./drive-grant-warnings";
import { getTeam } from "./get-team";
import { openCustomTeam } from "./open-custom-team";
import { recordTeam } from "./record-team";
import { requireRole } from "./require-role";
import type { TeamWithWarnings } from "./team-info";

async function storeArchived(caller: Caller, teamId: string): Promise<void> {
  const at = new Date();
  const isPending = and(
    eq(agentTeamInvitations.teamId, teamId),
    eq(agentTeamInvitations.status, "pending"),
  );
  const [pending] = await db.select({ total: count() }).from(agentTeamInvitations).where(isPending);
  await atomic([
    db
      .update(agentTeams)
      .set({ status: "archived", archivedAt: at, updatedAt: at })
      .where(
        and(
          eq(agentTeams.workspaceId, caller.workspaceId),
          eq(agentTeams.id, teamId),
          eq(agentTeams.status, "active"),
        ),
      ),
    db
      .update(agentTeamInvitations)
      .set({ status: "invalidated", respondedAt: at })
      .where(isPending),
    ...recordTeam(caller, {
      teamId,
      action: "archived",
      detail: { invalidatedInvitations: pending?.total ?? 0 },
      at,
    }),
  ]);
}

/** Reversible: access derived from membership stops, pending invitations are invalidated, membership history stays. Repeating it changes nothing. */
export async function archiveTeam(caller: Caller, teamId: string): Promise<TeamWithWarnings> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  if (team.status === "archived") return { team: await getTeam(caller, teamId), warnings: [] };
  requireRole(standing, ["owner"], "Only the owner or a workspace admin can archive this team");
  await storeArchived(caller, teamId);
  const warnings = await driveGrantWarnings(
    { workspaceId: caller.workspaceId, teamId },
    "drive_grants_suspended",
    "stay on file but give no access while it is archived",
  );
  return { team: await getTeam(caller, teamId), warnings };
}
