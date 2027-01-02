import { agentTeamMembers } from "@schema";
import { db } from "void/db";

import { databaseOutput as output } from "../../../../../support/database-output";
import { api } from "../../../../../support/teams-world";
import type { World } from "../../../../../support/teams-world";
import type { DatabasesSurface } from "../databases-surface";
import type { RunStep, Stage } from "./stage";

type Setting = { surface: DatabasesSurface; world: World; run: RunStep };

async function createCrew(world: World): Promise<string> {
  const crew = output.team(await api(world.ann, "POST", "/v1/teams", { name: "Crew" })).id;
  await db.insert(agentTeamMembers).values({
    workspaceId: world.workspaceId,
    teamId: crew,
    agentId: world.bob.id,
    role: "member",
    createdAt: new Date(),
  });
  return crew;
}

async function createDatabases({ surface, world, run }: Setting, crew: string): Promise<string> {
  const { ann, cy, allAgents } = world;
  await run("denied: blank name", surface.create(ann, { name: " " }), "invalid_input");
  await run(
    "denied: All Agents as the team",
    surface.create(ann, { name: "Everyone", team: allAgents }),
    "invalid_team",
  );
  await run(
    "denied: a team you are not in",
    surface.create(cy, { name: "Crew db", team: crew }),
    "invalid_team",
  );
  const details = { name: "Orders", description: "Customer orders" };
  const made = await run("create database", surface.create(ann, details));
  await run("denied: duplicate name", surface.create(ann, { name: "orders" }), "name_taken");
  await run("create team database", surface.create(ann, { name: "Crew orders", team: crew }));
  return output.database(made).id;
}

async function readAndRename({ surface, world, run }: Setting, id: string): Promise<void> {
  const { ann, cy } = world;
  const renamed = { name: "Orders 2026", description: "All orders" };
  await run("list", surface.list(ann));
  await run("get", surface.get(ann, id));
  await run("update", surface.update(ann, id, renamed));
  await run("denied: a stranger lists", surface.list(cy));
  await run("denied: a stranger opens it", surface.get(cy, id), "not_found");
  await run("denied: a stranger renames it", surface.update(cy, id, { name: "Mine" }), "not_found");
  const missing = "dbs_missing";
  await run("denied: unknown database provision", surface.provision(ann, missing), "not_found");
  await run("provision is safe to repeat", surface.provision(ann, id));
  await run("denied: unknown database", surface.get(ann, missing), "not_found");
}

/** Creates the databases of the scenario and gives the other parts what they need. */
export async function openStage(setting: Setting): Promise<Stage> {
  const crew = await createCrew(setting.world);
  const id = await createDatabases(setting, crew);
  await readAndRename(setting, id);
  return { ...setting, crew, id, customers: [id, "customers"], orders: [id, "orders"] };
}
