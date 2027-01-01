/**
 * Who is calling the API: the agent behind `Authorization: Bearer ia_…`. A revoked key, an agent that is not
 * active and a suspended workspace all count as no key.
 */
import { agents, apiKeys, workspaces } from "@schema";
import { and, eq, isNull } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import { MAIL_SELF, scopesFor } from "./scopes";
import type { Scope } from "./scopes";
import { hasKeyPrefix, hashKey } from "./secret";

export type Actor = {
  workspaceId: string;
  workspaceSlug: string;
  mailDomain: string;
  agentId: string;
  keyId: string;
  scopes: Scope[];
  role?: "admin" | "agent";
  /** A verified read-only subject. Never replaces the caller in audit records. */
  readAgentId?: string;
  /** Signed-in console member, for grants to a person. */
  userId?: string;
};

/** "Last used" is written at most this often. */
const USE_RESOLUTION_MS = 60_000;

export async function actorForKey(authorization: string | undefined): Promise<Actor | null> {
  const secret = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!secret || !hasKeyPrefix(secret)) return null;
  const [row] = await db
    .select({
      key: apiKeys,
      role: agents.role,
      permissions: agents.permissions,
      slug: workspaces.slug,
      mailDomain: workspaces.mailDomain,
    })
    .from(apiKeys)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, apiKeys.workspaceId), eq(agents.id, apiKeys.agentId)),
    )
    .innerJoin(workspaces, eq(workspaces.id, apiKeys.workspaceId))
    .where(
      and(
        eq(apiKeys.hash, await hashKey(secret)),
        isNull(apiKeys.revokedAt),
        eq(agents.status, "active"),
        eq(workspaces.status, "active"),
      ),
    )
    .limit(1);
  if (!row) return null;
  const { key } = row;
  if (
    !readOnly() &&
    (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > USE_RESOLUTION_MS)
  ) {
    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
  }
  // A permission taken from the agent stops working at once, whatever the key was issued with.
  const allowed = scopesFor(row.permissions);
  const scopes = key.scopes
    .split(" ")
    .filter((s): s is Scope => allowed.includes(s as Scope) || s === MAIL_SELF);
  return {
    role: row.role,
    workspaceId: key.workspaceId,
    workspaceSlug: row.slug,
    mailDomain: row.mailDomain,
    agentId: key.agentId,
    keyId: key.id,
    scopes,
  };
}
