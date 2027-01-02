import { agentTeamInvitations } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { activeAgent } from "./active-agent";
import type { Caller } from "./caller";
import { getTeam } from "./get-team";
import { handOver } from "./hand-over";
import { makeOwner } from "./make-owner";
import { memberRow } from "./member-row";
import { openCustomTeam } from "./open-custom-team";
import { ownerOf } from "./owner-of";
import { recordTeam } from "./record-team";
import { requireActive } from "./require-active";
import { requireRole } from "./require-role";
import type { TeamInfo } from "./team-info";

type Transfer = { workspaceId: string; teamId: string; from: string | null; to: string; at: Date };

/** Checks the transfer against who owns the team now: another request may have moved it a moment ago. */
async function planTransfer(caller: Caller, teamId: string, newOwnerId: string): Promise<Transfer> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  requireRole(standing, ["owner"], "Only the owner or a workspace admin can transfer this team");
  requireActive(team);
  const { workspaceId } = caller;
  const next = await activeAgent(workspaceId, newOwnerId);
  const current = await ownerOf(workspaceId, teamId);
  if (!standing.admin && current !== caller.agentId) {
    throw new ApiProblemError(
      409,
      "ownership_changed",
      "The team owner changed. Reload and try again",
    );
  }
  if (current === next.id) {
    throw new ApiProblemError(409, "already_owner", "That agent already owns this team");
  }
  return { workspaceId, teamId, from: current, to: next.id, at: new Date() };
}

/** An invitation the new Owner has not answered yet has lost its meaning. */
const dropInvitation = ({ teamId, to, at }: Transfer): SQLWrapper =>
  db
    .update(agentTeamInvitations)
    .set({ status: "invalidated", respondedAt: at })
    .where(
      and(
        eq(agentTeamInvitations.teamId, teamId),
        eq(agentTeamInvitations.agentId, to),
        eq(agentTeamInvitations.status, "pending"),
      ),
    );

/** Someone else may have changed the team at the same moment. Never leave it without an owner. */
async function requireTransferred({ workspaceId, teamId, from, to }: Transfer): Promise<void> {
  const owner = await ownerOf(workspaceId, teamId);
  if (owner === to) return;
  if (owner === null && from !== null) await makeOwner(teamId, from);
  throw new ApiProblemError(
    409,
    "ownership_changed",
    "The team changed while you were transferring it. Reload and try again",
  );
}

/**
 * Hands the team to an active agent: the new Owner and the old Owner's demotion to Member happen together, and the team
 * always has exactly one Owner. The new owner is a current member or any other active agent of the workspace (who is
 * then added), which is also the way an admin gives an ownerless team a replacement.
 */
export async function transferTeam(
  caller: Caller,
  teamId: string,
  newOwnerId: string,
): Promise<TeamInfo> {
  const transfer = await planTransfer(caller, teamId, newOwnerId);
  const { workspaceId, from, to, at } = transfer;
  const member = await memberRow(workspaceId, teamId, to);
  await atomic([...handOver(transfer), dropInvitation(transfer)]);
  await requireTransferred(transfer);
  await atomic(
    recordTeam(caller, {
      teamId,
      action: "ownership_transferred",
      subjectAgentId: to,
      detail: { from, to, added: member === null },
      at,
    }),
  );
  return getTeam(caller, teamId);
}
