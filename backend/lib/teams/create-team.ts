import { agents, agentTeamMembers, agentTeams } from "@schema";
import { and, count, eq } from "void/db";

import { ALL_AGENTS_NAME, TEAM_LIMIT } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import { activeAgent } from "./active-agent";
import type { AgentLite } from "./agents-by-id";
import type { Caller } from "./caller";
import { cleanDescription } from "./clean-description";
import { cleanTeamName } from "./clean-team-name";
import { ensureAllAgents } from "./ensure-all-agents";
import { getTeam } from "./get-team";
import { isNameTaken } from "./is-name-taken";
import { recordTeam } from "./record-team";
import { teamError } from "./team-error";
import type { TeamInfo } from "./team-info";

type NewTeam = { name: string; description: string; ownerId?: string | undefined };

/** The agent that owns what it creates needs the right to create teams, unless it is a workspace admin. */
async function requireMayCreate(caller: Caller, agentId: string): Promise<void> {
  const [self] = await db
    .select({ allowed: agents.canCreateTeams })
    .from(agents)
    .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.id, agentId)))
    .limit(1);
  if (!self?.allowed) throw teamError.forbidden("This agent may not create teams");
}

async function ownerFor(caller: Caller, wanted: string | undefined): Promise<AgentLite> {
  const ownerId = wanted ?? caller.agentId;
  if (ownerId === null) {
    throw new ApiProblemError(
      400,
      "owner_required",
      "A workspace admin must choose an active agent as the team's owner (ownerId)",
    );
  }
  const forItself = ownerId === caller.agentId;
  if (!forItself && !caller.admin) {
    throw teamError.forbidden("Only a workspace admin can create a team for another agent");
  }
  const owner = await activeAgent(caller.workspaceId, ownerId);
  if (forItself && !caller.admin) await requireMayCreate(caller, ownerId);
  return owner;
}

async function requireRoom(workspaceId: string): Promise<void> {
  const [custom] = await db
    .select({ total: count() })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.kind, "custom")));
  if ((custom?.total ?? 0) >= TEAM_LIMIT) {
    throw new ApiProblemError(
      409,
      "team_limit",
      `A workspace can have ${TEAM_LIMIT} teams, archived ones included`,
    );
  }
}

async function storeTeam(
  caller: Caller,
  owner: AgentLite,
  { name, description }: NewTeam,
): Promise<string> {
  const { workspaceId } = caller;
  const teamId = newId("tm");
  const nameKey = name.toLowerCase();
  const at = new Date();
  const times = { createdAt: at, updatedAt: at };
  await atomic([
    db.insert(agentTeams).values({ id: teamId, workspaceId, name, nameKey, description, ...times }),
    db
      .insert(agentTeamMembers)
      .values({ workspaceId, teamId, agentId: owner.id, role: "owner", createdAt: at }),
    ...recordTeam(caller, {
      teamId,
      action: "created",
      subjectAgentId: owner.id,
      detail: { name, owner: owner.slug },
      at,
    }),
  ]).catch(async (error: unknown) => {
    if (await isNameTaken(workspaceId, nameKey)) throw teamError.nameTaken();
    throw error;
  });
  return teamId;
}

/**
 * A new custom team with exactly one Owner. An active agent that may create teams owns what it creates; a workspace
 * admin must name an active agent of the workspace as owner (ownerId), unless it is an agent key creating for itself.
 */
export async function createTeam(caller: Caller, input: NewTeam): Promise<TeamInfo> {
  await ensureAllAgents(caller.workspaceId);
  const name = cleanTeamName(input.name);
  const description = cleanDescription(input.description);
  if (name.toLowerCase() === ALL_AGENTS_NAME.toLowerCase()) throw teamError.nameTaken();
  const owner = await ownerFor(caller, input.ownerId);
  await requireRoom(caller.workspaceId);
  return getTeam(caller, await storeTeam(caller, owner, { name, description }));
}
