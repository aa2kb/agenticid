import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { memberPeople } from "../member-people";
import type { RepoRow, Subject, Who } from "./model";
import { pickableTeams } from "./pickable-teams";

const invalid = (message: string): ApiProblemError =>
  new ApiProblemError(422, "invalid_subject", message);

async function checkAgent(workspaceId: string, agentId: string): Promise<void> {
  const [agent] = await db
    .select({ status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  if (agent?.status !== "active") throw invalid("Pick an active agent of this workspace");
}

async function checkPerson(workspaceId: string, userId: string): Promise<void> {
  const people = await memberPeople(workspaceId);
  if (!people.some((person) => person.id === userId)) {
    throw invalid("Pick a member of this workspace who has signed in to AgenticID");
  }
}

async function checkTeam(who: Who, teamId: string): Promise<void> {
  const teams = await pickableTeams(who);
  if (teams.some((team) => team.id === teamId)) return;
  throw invalid(
    who.type === "agent"
      ? "Pick All Agents or an active team you belong to"
      : "Pick All Agents or an active team",
  );
}

/** Refuses to share a repository with its owner, or with someone the owner cannot pick. */
export async function checkSubject(who: Who, repo: RepoRow, subject: Subject): Promise<void> {
  if (subject.type === repo.ownerType && subject.id === repo.ownerId) {
    throw invalid("The owner already has full access");
  }
  if (subject.type === "agent") return checkAgent(who.workspaceId, subject.id);
  if (subject.type === "user") return checkPerson(who.workspaceId, subject.id);
  return checkTeam(who, subject.id);
}
