import { agents, agentTeamMembers } from "@schema";
import { db } from "void/db";

import { api } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { read } from "./response";

/** A team of Ann's with more agents, added straight to the database so it holds more than a screenful. */
export async function seedBigTeam(world: World, size: number): Promise<string> {
  const { ann, suffix, workspaceId } = world;
  const team = read.team(await api(ann, "POST", "/v1/teams", { name: "Big" })).id;
  const createdAt = new Date();
  const people = Array.from({ length: size }, (_, index) => {
    const number = String(index).padStart(2, "0");
    const slug = `m${number}`;
    const displayName = `Member ${number}`;
    return { id: `ag_${suffix}_${slug}`, workspaceId, slug, displayName, createdAt };
  });
  await db.insert(agents).values(people);
  const members = people.map(({ id }) => ({
    workspaceId,
    teamId: team,
    agentId: id,
    role: "member" as const,
    createdAt,
  }));
  await db.insert(agentTeamMembers).values(members);
  return team;
}
