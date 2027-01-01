import { agents } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import { memberPeople } from "../member-people";
import type { Who } from "./access";
import { openSharing } from "./open-sharing";
import { pickableTeams } from "./pickable-teams";
import { workspaceName } from "./workspace-name";

type Candidates = {
  agents: { id: string; name: string; slug: string }[];
  teams: Awaited<ReturnType<typeof pickableTeams>>;
  people: Awaited<ReturnType<typeof memberPeople>>;
  workspace: { id: string; name: string };
};

async function loadActiveAgents({ workspaceId }: Who): Promise<Candidates["agents"]> {
  return db
    .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.status, "active")))
    .orderBy(asc(agents.displayName));
}

/** Active agents, workspace people, the whole workspace and the teams that can still be picked. */
export async function candidates(who: Who, databaseId: string): Promise<Candidates> {
  await openSharing(who, databaseId);
  const { workspaceId } = who;
  const [active, teams, people, name] = await Promise.all([
    loadActiveAgents(who),
    pickableTeams(who),
    memberPeople(workspaceId),
    workspaceName(workspaceId),
  ]);
  return { agents: active, teams, people, workspace: { id: workspaceId, name } };
}
