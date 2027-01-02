import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { db } from "void/db";

import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

type Agent = { id: string; key: string; address: string };

/** Create an isolated workspace and credentials for each named mailbox. */
export async function team(name: string, slugs: readonly string[]): Promise<Record<string, Agent>> {
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: name,
    name,
    mailDomain: "mail.agenticid.cloud",
    createdAt: new Date(),
  });
  const out: Record<string, Agent> = {};
  for (const slug of slugs) {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    const address = `${slug}.${name}@mail.agenticid.cloud`;
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: `Agent ${slug}`, createdAt: new Date() });
    await db
      .insert(mailboxes)
      .values({ id: `mb_${id}`, workspaceId, agentId: id, address, createdAt: new Date() });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: "mail:self",
      createdAt: new Date(),
    });
    out[slug] = { id, key, address };
  }
  return out;
}
