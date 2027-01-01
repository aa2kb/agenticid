/** Console and public API use the same transaction. Only explicit role edits affect existing keys. */
import { agents, apiKeys } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { getAgent } from "../agents/read";
import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import { requireAdmin } from "./access";
import type { Actor } from "./actor";
import { findKey, toKeyInfo } from "./read";
import type { ApiKeyInfo } from "./read";
import { scopesFor } from "./scopes";
import { hashKey, newKeySecret, shownPrefix } from "./secret";

export type IssuedKey = { key: string; apiKey: ApiKeyInfo };
type Target = Pick<typeof agents.$inferSelect, "id" | "status" | "role">;
export type Options = { name?: string | undefined; role?: Target["role"] | undefined };

export function roleChange(author: Author, agent: Target, role: Target["role"], at = new Date()) {
  if (agent.status !== "active") {
    throw new ApiProblem(409, "agent_not_active", "Choose an active agent");
  }
  return [
    db
      .update(agents)
      .set({ role })
      .where(and(eq(agents.workspaceId, author.workspaceId), eq(agents.id, agent.id))),
    auditEntry(author, `agent.role_${role}`, "agent", agent.id, at),
  ] as const;
}

export async function mint(
  author: Author,
  target: Target,
  options: Options,
  rotation?: Actor,
): Promise<IssuedKey> {
  if (target.status !== "active") {
    throw new ApiProblem(409, "agent_not_active", "Keys are issued for active agents only");
  }
  const key = newKeySecret();
  const at = new Date();
  const row = {
    id: newId("key"),
    workspaceId: author.workspaceId,
    agentId: target.id,
    name: options.name ?? "",
    hash: await hashKey(key),
    prefix: shownPrefix(key),
    scopes: (rotation?.scopes ?? scopesFor("")).join(" "),
    createdAt: at,
    lastUsedAt: null,
    revokedAt: null,
  };
  await atomic([
    db.insert(apiKeys).values(row),
    auditEntry(author, rotation ? "api_key.rotated" : "api_key.issued", "api_key", row.id, at),
    ...(options.role && options.role !== target.role
      ? roleChange(author, target, options.role, at)
      : []),
    ...(rotation
      ? [
          db
            .update(apiKeys)
            .set({ revokedAt: at })
            .where(
              and(eq(apiKeys.workspaceId, author.workspaceId), eq(apiKeys.id, rotation.keyId)),
            ),
          auditEntry(author, "api_key.revoked", "api_key", rotation.keyId, at),
        ]
      : []),
  ]);
  return { key, apiKey: toKeyInfo(row) };
}

/** A bodyless self POST preserves the original rotate operation. A named key is always additional. */
export async function issueKey(
  actor: Actor,
  agentId: string,
  options: Options = {},
): Promise<IssuedKey> {
  requireAdmin(actor);
  const target = await getAgent(actor, agentId);
  const rotation = actor.agentId === agentId && !options.name;
  const old = rotation ? await findKey(actor, actor.keyId) : null;
  if (old?.revokedAt) throw new ApiProblem(401, "unauthorized", "A valid API key is required");
  try {
    return await mint(
      { workspaceId: actor.workspaceId, actorId: actor.agentId, actorType: "agent" },
      target,
      { ...options, name: options.name ?? old?.name },
      rotation ? actor : undefined,
    );
  } catch (error) {
    if (rotation && (await findKey(actor, actor.keyId)).revokedAt) {
      throw new ApiProblem(401, "unauthorized", "A valid API key is required");
    }
    throw error;
  }
}
