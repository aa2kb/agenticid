/** A workspace with three agents, two members and a person who is not one, for the tests of databases. */
import { agents, users, workspaces } from "@schema";
import { db } from "void/db";

import type { Who } from "@/server/databases/access";

import { uniqueName } from "./unique-name";

type Team = { id: string; name: string };
type Person = { slug: string; kind: "user" | "guest" };

/** The seeded identities: agents act, people are named by their user ID. */
export type DatabaseTeam = {
  workspaceId: string;
  ann: Who;
  bob: Who;
  cy: Who;
  pat: string;
  quinn: string;
  outsider: string;
};

async function addAgent(team: Team, slug: string): Promise<Who> {
  const id = `ag_${team.name}_${slug}`;
  await db.insert(agents).values({
    id,
    workspaceId: team.id,
    slug,
    displayName: slug.toUpperCase(),
    createdAt: new Date(),
  });
  return { workspaceId: team.id, agentId: id };
}

async function addPerson(team: Team, { slug, kind }: Person): Promise<string> {
  const id = `us_${team.name}_${slug}`;
  const now = new Date();
  await db.insert(users).values({
    id,
    clerkUserId: `${kind}_${team.name}_${slug}`,
    email: `${slug}@${team.name}.test`,
    firstName: slug.toUpperCase(),
    lastName: "Person",
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

/** Adds a new workspace with its agents and people to the test database. */
export async function seedDatabaseTeam(): Promise<DatabaseTeam> {
  const name = uniqueName("p");
  const team = { id: `ws_${name}`, name };
  await db.insert(workspaces).values({
    id: team.id,
    slug: `${name}-co`,
    name: `${name} Co`,
    clerkOrgId: `org_${name}`,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: new Date(),
  });
  return {
    workspaceId: team.id,
    ann: await addAgent(team, "ann"),
    bob: await addAgent(team, "bob"),
    cy: await addAgent(team, "cy"),
    pat: await addPerson(team, { slug: "pat", kind: "user" }),
    quinn: await addPerson(team, { slug: "quinn", kind: "user" }),
    outsider: await addPerson(team, { slug: "outsider", kind: "guest" }),
  };
}
