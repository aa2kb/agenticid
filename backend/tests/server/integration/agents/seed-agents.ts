import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { db } from "void/db";

import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

type Person = { id: string; key: string; keyId: string };
type Workspace = { workspaceId: string; boss: Person; worker: Person };

/** A workspace with one manager agent and one worker agent, each holding a test key. */
export async function seed(name: string): Promise<Workspace> {
  const now = new Date();
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    createdAt: now,
  });
  const person = async (role: "boss" | "worker"): Promise<Person> => {
    const id = `ag_${name}_${role}`;
    const key = newKeySecret();
    const permissions = role === "boss" ? ("agents:write" as const) : ("" as const);
    await db.insert(agents).values({
      id,
      workspaceId,
      slug: role,
      displayName: role,
      role: role === "boss" ? "admin" : "agent",
      permissions,
      createdAt: now,
    });
    await db.insert(mailboxes).values({
      id: `mb_${id}`,
      workspaceId,
      agentId: id,
      address: `${role}.${name}-co@mail.agenticid.cloud`,
      createdAt: now,
    });
    const scopes = role === "boss" ? "mail:self drive:self agents:write" : "mail:self drive:self";
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes,
      createdAt: now,
    });
    return { id, key, keyId: `key_${id}` };
  };
  return { workspaceId, boss: await person("boss"), worker: await person("worker") };
}
