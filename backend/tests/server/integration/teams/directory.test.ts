/** Agents created straight into teams, and the directory that lists them. */
import "./setup";
import { expect, it } from "vitest";

import { seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { read } from "./response";
import { slugsOf } from "./slugs-of";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";

const AVATAR = { shape: "soft", eyes: "oval", color: "rose" };
type Teams = { research: string; ops: string; old: string };

/** Ann's teams Research and Ops, and the archived team Old. */
async function createTeams(surface: Surface, { ann }: World): Promise<Teams> {
  const research = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  const ops = read.team(await surface.createTeam(ann, { name: "Ops" })).id;
  const old = read.team(await surface.createTeam(ann, { name: "Old" })).id;
  await surface.archive(ann, old);
  return { research, ops, old };
}

it.each(surfaces)(
  "puts a new agent in several teams at once, and agrees everywhere ($name)",
  async (surface) => {
    const world = await seedWorld();
    const { ann, boss } = world;
    const { research, ops } = await createTeams(surface, world);
    const teams = [research, ops];
    const input = { slug: "eve", name: "Eve", teams, avatar: AVATAR };
    const made = await surface.createAgent(boss, input);
    expect(made.ok).toBe(true);
    expect(read.agent(made).avatar).toEqual(AVATAR);
    // Creating from a custom team includes it; the rest are optional extras. All Agents is automatic.
    expect(slugsOf(await surface.members(ann, research))).toContain("eve");
    expect(slugsOf(await surface.members(ann, ops))).toContain("eve");
    const profile = await surface.profile(boss, "eve");
    const memberships = read.memberships(profile).map(({ name, role }) => `${name}:${role}`);
    expect(memberships.toSorted()).toEqual(["All Agents:member", "Ops:member", "Research:member"]);
    expect(read.agent(profile).avatar).toEqual(AVATAR);
  },
);

it.each(surfaces)("creates no agent when a team refuses it ($name)", async (surface) => {
  const world = await seedWorld();
  const { allAgents, ann, boss } = world;
  const { old } = await createTeams(surface, world);
  const createIn = (slug: string, team: string): ReturnType<Surface["createAgent"]> =>
    surface.createAgent(boss, { slug, name: slug, teams: [team] });
  expect((await createIn("fay", "nope")).ok).toBe(false);
  expect((await createIn("gus", old)).code).toBe("team_archived");
  expect((await createIn("hal", allAgents)).ok).toBe(true);
  expect((await surface.createAgent(ann, { slug: "ivy", name: "Ivy" })).code).toBe("forbidden");
  const everyone = slugsOf(await surface.agents(boss), "agents");
  expect(everyone.toSorted()).toEqual(["ann", "bob", "boss", "cy", "dee", "hal"]);
});

it.each(surfaces)("lists, searches and pages the active agents ($name)", async (surface) => {
  const world = await seedWorld();
  const { allAgents, boss } = world;
  const { research } = await createTeams(surface, world);
  await surface.createAgent(boss, { slug: "eve", name: "Eve", teams: [research] });
  await surface.createAgent(boss, { slug: "hal", name: "Hal" });
  const slugsFor = async (query: Parameters<Surface["agents"]>[1]): Promise<string[]> =>
    slugsOf(await surface.agents(boss, query), "agents");
  const all = ["ann", "bob", "boss", "cy", "dee", "eve", "hal"];
  expect((await slugsFor({ team: allAgents })).toSorted()).toEqual(all);
  expect(await slugsFor({ team: research })).toEqual(["ann", "eve"]);
  expect(await slugsFor({ team: research, q: "ev" })).toEqual(["eve"]);
  expect(await slugsFor({ q: "EV" })).toEqual(["eve"]);
  const one = await surface.agents(boss, { limit: 3 });
  expect(read.agents(one)).toHaveLength(3);
  expect(read.total(one)).toBe(7);
  const two = await surface.agents(boss, { limit: 3, cursor: read.cursor(one) });
  const three = await surface.agents(boss, { limit: 3, cursor: read.cursor(two) });
  expect([one, two, three].flatMap((page) => slugsOf(page, "agents"))).toEqual(await slugsFor({}));
  expect(read.next(three)).toBeNull();
});

it.each(surfaces)("hides from a worker what only admins may know ($name)", async (surface) => {
  const { ann } = await seedWorld();
  const [seen] = read.agents(await surface.agents(ann));
  if (!seen) throw new Error("Expected an agent in the directory");
  expect(seen).not.toHaveProperty("manager");
  expect(seen).not.toHaveProperty("canCreateTeams");
  expect(seen.teams[0]).toMatchObject({ name: "All Agents" });
});
