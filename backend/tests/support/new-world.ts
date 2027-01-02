import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { db } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

import { uniqueName } from "./unique-name";

export type Person = { id: string; slug: string; key: string };
export type World = {
  workspaceId: string;
  suffix: string;
  boss: Person;
  ann: Person;
  bob: Person;
  cy: Person;
  dee: Person;
  allAgents: string;
};
type NewPerson = { world: string; slug: string; role: "admin" | "agent" };

const createdAt = new Date();

async function seedPerson({ world, slug, role }: NewPerson): Promise<Person> {
  const id = `ag_${world}_${slug}`;
  const workspaceId = `ws_${world}`;
  const permissions = role === "admin" ? "agents:write" : "";
  const displayName = slug.charAt(0).toUpperCase() + slug.slice(1);
  await db
    .insert(agents)
    .values({ id, workspaceId, slug, displayName, role, permissions, createdAt });
  const address = `${slug}.${world}-co@mail.agenticid.cloud`;
  const mailbox = { id: `mb_${id}`, workspaceId, agentId: id, address, createdAt };
  await db.insert(mailboxes).values(mailbox);
  const key = newKeySecret();
  await db.insert(apiKeys).values({
    id: `key_${id}`,
    workspaceId,
    agentId: id,
    hash: await hashKey(key),
    prefix: shownPrefix(key),
    scopes: `mail:self drive:self ${permissions}`.trim(),
    createdAt,
  });
  return { id, slug, key };
}

/** A workspace as it is right after it was made: a manager and workers with keys, and no team yet, not even All Agents. */
export async function newWorld(): Promise<World> {
  const world = uniqueName("w");
  const workspaceId = `ws_${world}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${world}-co`,
    name: world,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt,
  });
  return {
    workspaceId,
    suffix: world,
    boss: await seedPerson({ world, slug: "boss", role: "admin" }),
    ann: await seedPerson({ world, slug: "ann", role: "agent" }),
    bob: await seedPerson({ world, slug: "bob", role: "agent" }),
    cy: await seedPerson({ world, slug: "cy", role: "agent" }),
    dee: await seedPerson({ world, slug: "dee", role: "agent" }),
    allAgents: allAgentsId(workspaceId),
  };
}
