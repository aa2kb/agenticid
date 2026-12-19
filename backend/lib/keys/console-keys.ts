/**
 * Keys issued from the console by a workspace admin . They carry
 * `mail:self` only, never `agents:write`, so a console key can read and send its own agent's mail and nothing else.
 */
import { agents, apiKeys } from "@schema";
import { and, count, db, desc, eq, isNull } from "void/db";
import { auditEntry } from "../agents/audit-entry";
import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";
import type { MemberSession } from "../agents/create-from-console";
import { scopesFor } from "./scopes";
import { hashKey, newKeySecret, shownPrefix } from "./secret";
import { toKeyInfo, type ApiKeyInfo } from "./read";

/** Active keys one agent may hold, so a lost key is replaced rather than piled up. */
export const MAX_ACTIVE_KEYS_PER_AGENT = 5;

async function adminAgent({ orgId, orgRole }: MemberSession, slug: string) {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblem(403, "forbidden", "This team is not available");
  if (orgRole !== ADMIN_ROLE) throw new ApiProblem(403, "forbidden", "Only team admins can manage keys");
  const [agent] = await db.select().from(agents).where(and(eq(agents.workspaceId, workspace.id), eq(agents.slug, slug))).limit(1);
  if (!agent) throw new ApiProblem(404, "not_found", "Not found");
  return { workspace, agent };
}

export async function listConsoleKeys(session: MemberSession, slug: string): Promise<ApiKeyInfo[]> {
  const { workspace, agent } = await adminAgent(session, slug);
  const rows = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, workspace.id), eq(apiKeys.agentId, agent.id)))
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
  return rows.map(toKeyInfo);
}

export async function issueConsoleKey(session: MemberSession, slug: string): Promise<{ key: string; apiKey: ApiKeyInfo }> {
  const { workspace, agent } = await adminAgent(session, slug);
  if (agent.status !== "active") throw new ApiProblem(409, "agent_not_active", "Keys are issued for active agents only");
  const [active] = await db
    .select({ total: count() })
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, workspace.id), eq(apiKeys.agentId, agent.id), isNull(apiKeys.revokedAt)));
  if ((active?.total ?? 0) >= MAX_ACTIVE_KEYS_PER_AGENT) {
    throw new ApiProblem(409, "key_limit", `An agent can hold ${MAX_ACTIVE_KEYS_PER_AGENT} active keys. Revoke one first`);
  }
  const key = newKeySecret();
  const createdAt = new Date();
  const row = { id: newId("key"), workspaceId: workspace.id, agentId: agent.id, hash: await hashKey(key), prefix: shownPrefix(key), scopes: scopesFor("").join(" "), createdAt, lastUsedAt: null, revokedAt: null };
  await db.batch([db.insert(apiKeys).values(row), auditEntry({ workspaceId: workspace.id, actorType: "member", actorId: session.userId }, "api_key.issued", "api_key", row.id, createdAt)]);
  return { key, apiKey: toKeyInfo(row) };
}

export async function revokeConsoleKey(session: MemberSession, slug: string, keyId: string): Promise<ApiKeyInfo> {
  const { workspace, agent } = await adminAgent(session, slug);
  const [row] = await db.select().from(apiKeys).where(and(eq(apiKeys.workspaceId, workspace.id), eq(apiKeys.agentId, agent.id), eq(apiKeys.id, keyId))).limit(1);
  if (!row) throw new ApiProblem(404, "not_found", "Not found");
  if (row.revokedAt) return toKeyInfo(row);
  const revokedAt = new Date();
  await db.batch([
    db.update(apiKeys).set({ revokedAt }).where(and(eq(apiKeys.workspaceId, workspace.id), eq(apiKeys.id, keyId), isNull(apiKeys.revokedAt))),
    auditEntry({ workspaceId: workspace.id, actorType: "member", actorId: session.userId }, "api_key.revoked", "api_key", keyId, revokedAt),
  ]);
  return toKeyInfo({ ...row, revokedAt });
}
