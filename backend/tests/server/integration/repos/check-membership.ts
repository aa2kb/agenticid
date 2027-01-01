import { agents, agentTeams, agentTeamMembers } from "@schema";
import { expect } from "vitest";
import { and, db, eq } from "void/db";

import type { World } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { wire } = gitAccess;
const { api, token, share } = repoClient;

async function seedTeam(our: World): Promise<{ teamId: string; at: Date }> {
  const at = new Date();
  const teamId = `tm_${our.suffix}_ops`;
  await db.insert(agentTeams).values({
    id: teamId,
    workspaceId: our.workspaceId,
    name: "Operations",
    nameKey: "operations",
    createdAt: at,
  });
  await db.insert(agentTeamMembers).values([
    {
      workspaceId: our.workspaceId,
      teamId,
      agentId: our.ann.id,
      role: "owner",
      createdAt: at,
    },
    { workspaceId: our.workspaceId, teamId, agentId: our.cy.id, createdAt: at },
  ]);
  return { teamId, at };
}

/** Check token access across direct grants, team changes and agent deactivation. */
export async function checkMembership({
  our,
  repo,
}: {
  our: World;
  repo: Repository;
}): Promise<void> {
  const { teamId, at } = await seedTeam(our);
  await share(our.ann, repo.id, { subjectType: "team", subjectId: teamId, role: "write" });
  const direct = await share(our.ann, repo.id, {
    subjectType: "agent",
    subjectId: our.cy.id,
    role: "read",
  });
  const read = await token(our.cy, repo.id, "read");
  const write = await token(our.cy, repo.id, "write");
  expect(await wire(repo, write)).toEqual({ fetch: 200, push: 200 });

  await db
    .delete(agentTeamMembers)
    .where(and(eq(agentTeamMembers.teamId, teamId), eq(agentTeamMembers.agentId, our.cy.id)));
  expect(await wire(repo, write)).toEqual({ fetch: 401, push: 401 });
  expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

  await db
    .insert(agentTeamMembers)
    .values({ workspaceId: our.workspaceId, teamId, agentId: our.cy.id, createdAt: at });
  await api(our.ann, "DELETE", `/v1/repos/${repo.id}/access/${direct.id}`);
  // The team's Write covers the direct grant's Read token.
  expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });
  const teamWrite = await token(our.cy, repo.id, "write");
  await db
    .update(agentTeams)
    .set({ status: "archived", archivedAt: at })
    .where(eq(agentTeams.id, teamId));
  expect(await wire(repo, teamWrite)).toEqual({ fetch: 401, push: 401 });
  expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });

  await share(our.ann, repo.id, { subjectType: "team", subjectId: our.allAgents, role: "read" });
  const dee = await token(our.dee, repo.id, "read");
  expect((await wire(repo, dee)).fetch).toBe(200);
  await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, our.dee.id));
  expect((await wire(repo, dee)).fetch).toBe(401);
  await db.update(agents).set({ status: "active" }).where(eq(agents.id, our.dee.id));
  expect((await wire(repo, dee)).fetch).toBe(401);
}
