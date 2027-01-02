import { agents, apiKeys, workspaces } from "@schema";
import { db } from "void/db";

import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

import { uniqueName } from "../../../support/unique-name";

/** An agent with a Drive key. */
export type Person = { id: string; key: string; slug: string };

/** A workspace with three agents, each holding a key with the drive scope. */
export type Workspace = { workspaceId: string; ann: Person; bob: Person; cy: Person };
/** Create the agents in a fresh workspace with separate credentials. */
export async function seed(): Promise<Workspace> {
  const now = new Date();
  const name = uniqueName("w");
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  const person = async (slug: string): Promise<Person> => {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: slug.toUpperCase(), createdAt: now });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: "mail:self drive:self",
      createdAt: now,
    });
    return { id, key, slug };
  };
  return {
    workspaceId,
    ann: await person("ann"),
    bob: await person("bob"),
    cy: await person("cy"),
  };
}
