import { agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { activeAgent } from "./active-agent";
import { agentsById } from "./agents-by-id";
import type { Caller } from "./caller";
import { driveGrantWarnings } from "./drive-grant-warnings";
import { getTeam } from "./get-team";
import { handOver } from "./hand-over";
import { openCustomTeam } from "./open-custom-team";
import { ownerOf } from "./owner-of";
import { recordTeam } from "./record-team";
import { requireRole } from "./require-role";
import { teamError } from "./team-error";
import type { TeamWithWarnings } from "./team-info";

type Owners = { current: string | null; replacement: string | null };

async function isActive(workspaceId: string, agentId: string | null): Promise<boolean> {
  if (agentId === null) return false;
  const found = await agentsById(workspaceId, [agentId]);
  return found.get(agentId)?.status === "active";
}

/** Who owns the team once it is back: the Owner it had, or the active agent an admin chose instead. */
async function ownersFor(
  caller: Caller,
  teamId: string,
  wanted: string | undefined,
): Promise<Owners> {
  const { workspaceId } = caller;
  const current = await ownerOf(workspaceId, teamId);
  const currentActive = await isActive(workspaceId, current);
  if (wanted !== undefined && wanted !== current) {
    if (!caller.admin) {
      throw teamError.forbidden("Only a workspace admin can choose a new owner while restoring");
    }
    const replacement = await activeAgent(workspaceId, wanted);
    return { current, replacement: replacement.id };
  }
  if (!currentActive && wanted === undefined) {
    throw new ApiProblemError(
      409,
      "owner_inactive",
      "The team's owner is no longer active. A workspace admin can restore it with a new owner (ownerId)",
    );
  }
  return { current, replacement: null };
}

async function storeRestored(
  caller: Caller,
  teamId: string,
  { current, replacement }: Owners,
): Promise<void> {
  const { workspaceId } = caller;
  const at = new Date();
  await atomic([
    db
      .update(agentTeams)
      .set({ status: "active", archivedAt: null, updatedAt: at })
      .where(
        and(
          eq(agentTeams.workspaceId, workspaceId),
          eq(agentTeams.id, teamId),
          eq(agentTeams.status, "archived"),
        ),
      ),
    ...(replacement === null
      ? []
      : handOver({ workspaceId, teamId, from: current, to: replacement, at })),
    ...recordTeam(caller, {
      teamId,
      action: "restored",
      subjectAgentId: replacement ?? undefined,
      detail: { newOwner: replacement },
      at,
    }),
  ]);
}

/** Brings membership back as it was. The team needs an active owner: an admin may name a replacement (ownerId). */
export async function restoreTeam(
  caller: Caller,
  teamId: string,
  ownerId?: string,
): Promise<TeamWithWarnings> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  if (team.status === "active") return { team: await getTeam(caller, teamId), warnings: [] };
  requireRole(standing, ["owner"], "Only the owner or a workspace admin can restore this team");
  await storeRestored(caller, teamId, await ownersFor(caller, teamId, ownerId));
  const warnings = await driveGrantWarnings(
    { workspaceId: caller.workspaceId, teamId },
    "drive_grants_retained",
    "are active again: its members regain that access",
  );
  return { team: await getTeam(caller, teamId), warnings };
}
