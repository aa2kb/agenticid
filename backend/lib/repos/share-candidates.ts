import { agents } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import { logFailure } from "../log-failure";
import { memberPeople } from "../member-people";
import type { Who } from "./model";
import { ownerOnly } from "./owner-only";
import { pickableTeams } from "./pickable-teams";
import type { PickableTeam } from "./pickable-teams";

type PickableAgent = { id: string; name: string; slug: string };

export type Candidates = {
  agents: PickableAgent[];
  teams: PickableTeam[];
  people: Awaited<ReturnType<typeof memberPeople>>;
};

const activeAgents = async (workspaceId: string): Promise<PickableAgent[]> =>
  db
    .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.status, "active")))
    .orderBy(asc(agents.displayName));

/** Who the owner can share with: active agents, teams and people, without the owner. */
export async function shareCandidates(who: Who, repoId: string): Promise<Candidates> {
  const { repo } = await ownerOnly(who, repoId);
  const [agentRows, teams, people] = await Promise.all([
    activeAgents(who.workspaceId),
    pickableTeams(who),
    // Without Clerk, agents and teams can still be shared with.
    memberPeople(who.workspaceId).catch(logFailure("Members could not be listed")),
  ]);
  return {
    agents: agentRows.filter(({ id }) => !(repo.ownerType === "agent" && id === repo.ownerId)),
    teams,
    people: (people ?? []).filter(({ id }) => !(repo.ownerType === "user" && id === repo.ownerId)),
  };
}
