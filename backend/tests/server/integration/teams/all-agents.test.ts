/** All Agents: the one automatic team of a workspace. It follows the agents, and nobody can change it. */
import "./setup";
import { agentTeamMembers, agentTeams } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { ensureAllAgents } from "@/server/teams/ensure-all-agents";

import { api, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { read } from "./response";
import { slugsOf } from "./slugs-of";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";

const AUTOMATIC = {
  name: "All Agents",
  kind: "all_agents",
  default: true,
  automatic: true,
  status: "active",
  role: "member",
  memberCount: 5,
};

/** Every change somebody may try, by who would be allowed to make it in a team of their own. */
async function changes(surface: Surface, world: World): Promise<Record<string, string | null>> {
  const { allAgents, ann, boss } = world;
  const own = await surface.createTeam(ann, { name: "All Agents" });
  return {
    rename: (await surface.updateTeam(boss, allAgents, { name: "Everyone" })).code,
    archive: (await surface.archive(boss, allAgents)).code,
    transfer: (await surface.transfer(boss, allAgents, ann.slug)).code,
    remove: (await surface.removeMember(boss, allAgents, ann.slug)).code,
    role: (await surface.setRole(boss, allAgents, { agent: ann.slug, role: "manager" })).code,
    leave: (await surface.leave(ann, allAgents)).code,
    invite: (await surface.invite(boss, allAgents, { agent: ann.slug })).code,
    "take its name": own.code,
  };
}

it.each(surfaces)("is one automatic, default team with every agent ($name)", async (surface) => {
  const world = await seedWorld();
  await ensureAllAgents(world.workspaceId);
  await ensureAllAgents(world.workspaceId);
  const stored = db.select().from(agentTeams).where(eq(agentTeams.workspaceId, world.workspaceId));
  expect(await stored).toHaveLength(1);
  const [first] = read.teams(await surface.listTeams(world.ann));
  expect(first).toMatchObject({ ...AUTOMATIC, id: world.allAgents });
  const roster = await surface.members(world.ann, world.allAgents);
  expect(slugsOf(roster).toSorted()).toEqual(["ann", "bob", "boss", "cy", "dee"]);
  const members = read.members(roster);
  expect(members.every(({ automatic, role }) => automatic && role === "member")).toBe(true);
  // Every member carries an avatar, for the cards of the directory.
  expect(members.every(({ avatar }) => avatar.shape && avatar.eyes && avatar.color)).toBe(true);
});

it.each(surfaces)("refuses every change to it, an admin's included ($name)", async (surface) => {
  const world = await seedWorld();
  const automatic = "automatic_team";
  expect(await changes(surface, world)).toEqual({
    rename: automatic,
    archive: automatic,
    transfer: automatic,
    remove: automatic,
    role: automatic,
    leave: automatic,
    invite: automatic,
    "take its name": "name_taken",
  });
  const members = db
    .select()
    .from(agentTeamMembers)
    .where(eq(agentTeamMembers.teamId, world.allAgents));
  expect(await members).toHaveLength(0);
});

it.each(surfaces)("follows the agents' status ($name)", async (surface) => {
  const { allAgents, ann, boss, dee } = await seedWorld();
  const shown = async (): Promise<{
    members: string[];
    agents: string[];
    count: number | undefined;
  }> => {
    const [team] = read.teams(await surface.listTeams(ann));
    return {
      members: slugsOf(await surface.members(ann, allAgents)).toSorted(),
      agents: slugsOf(await surface.agents(ann, { team: allAgents }), "agents").toSorted(),
      count: team?.memberCount,
    };
  };
  await surface.deactivateAgent(boss, dee.id);
  const without = ["ann", "bob", "boss", "cy"];
  expect(await shown()).toEqual({ members: without, agents: without, count: 4 });
  expect((await surface.reactivateAgent(boss, dee.id)).ok).toBe(true);
  const everyone = [...without, "dee"];
  expect(await shown()).toEqual({ members: everyone, agents: everyone, count: 5 });
  // Repeating it changes nothing.
  expect((await surface.reactivateAgent(boss, dee.id)).ok).toBe(true);
});

it("gives no admin power, and no way into another agent's keys or private drive", async () => {
  const { ann, bob } = await seedWorld();
  const agent = { slug: "x", displayName: "x" };
  expect((await api(ann, "POST", "/v1/agents", agent)).status).toBe(403);
  expect((await api(ann, "GET", `/v1/agents/${bob.id}/keys`)).status).toBe(403);
  const mine = read.privateDrive(await api(bob, "GET", "/v1/drives"));
  expect((await api(ann, "GET", `/v1/drives/${mine}/nodes`)).status).toBe(404);
});
