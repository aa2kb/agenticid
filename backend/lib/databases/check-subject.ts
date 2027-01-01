import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import { memberPeople } from "../member-people";
import type { Who } from "./access";
import type { GrantInput, SubjectType } from "./grant-info";
import { pickableTeams } from "./pickable-teams";

const REFUSALS: Readonly<Record<SubjectType, string>> = {
  agent: "Pick an active agent of this workspace",
  team: "Pick All Agents or an active team you belong to",
  user: "Pick a member of this workspace who has signed in to AgenticID",
  workspace: "Pick this workspace",
};

async function isActiveAgent({ workspaceId }: Who, agentId: string): Promise<boolean> {
  const [agent] = await db
    .select({ status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  return agent?.status === "active";
}

async function isPickable(who: Who, { subjectId, subjectType }: GrantInput): Promise<boolean> {
  switch (subjectType) {
    case "agent": {
      return isActiveAgent(who, subjectId);
    }
    case "user": {
      const people = await memberPeople(who.workspaceId);
      return people.some(({ id }) => id === subjectId);
    }
    case "workspace": {
      return subjectId === who.workspaceId;
    }
    case "team": {
      const teams = await pickableTeams(who);
      return teams.some(({ id }) => id === subjectId);
    }
  }
}

/** Refuses to share with an agent, team, person or workspace this Owner cannot pick. */
export async function checkSubject(who: Who, input: GrantInput): Promise<void> {
  if (await isPickable(who, input)) return;
  throw new ApiProblem(422, "invalid_subject", REFUSALS[input.subjectType]);
}
