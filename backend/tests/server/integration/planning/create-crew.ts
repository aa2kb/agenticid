import { agentTeamMembers } from "@schema";
import { db } from "void/db";

import type { World } from "../../../support/teams-world";
import { api } from "../../../support/teams-world";
import { response } from "./planning-response";

/** Create the shared team through the API and add the second agent to its membership. */
export async function createCrew(world: World): Promise<string> {
  const team = response.team.parse(
    (await api(world.ann, "POST", "/v1/teams", { name: "Crew" })).data,
  ).team;
  await db.insert(agentTeamMembers).values({
    workspaceId: world.workspaceId,
    teamId: team.id,
    agentId: world.bob.id,
    role: "member",
    createdAt: new Date(),
  });

  return team.id;
}
