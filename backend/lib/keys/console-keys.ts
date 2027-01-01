import { agents, apiKeys } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { MemberSession } from "../agents/create-from-console";
import { ApiProblem } from "../api/problem";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";
import { mint, roleChange } from "./issue";
import type { Options, IssuedKey } from "./issue";
import { inventory, toKeyInfo } from "./read";
import type { ApiKeyInfo } from "./read";

async function adminAgent({ orgId, orgRole }: MemberSession, slug: string) {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblem(403, "forbidden", "This team is not available");
  if (orgRole !== ADMIN_ROLE) {
    throw new ApiProblem(403, "forbidden", "Only team admins can manage keys");
  }
  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.workspaceId, workspace.id), eq(agents.slug, slug)))
    .limit(1);
  if (!agent) throw new ApiProblem(404, "not_found", "Not found");
  return { workspace, agent };
}

export async function listConsoleKeys(session: MemberSession, slug: string): Promise<ApiKeyInfo[]> {
  const { workspace, agent } = await adminAgent(session, slug);
  return inventory(workspace.id, agent.id);
}

export async function issueConsoleKey(
  session: MemberSession,
  slug: string,
  options: Options = {},
): Promise<IssuedKey> {
  const { workspace, agent } = await adminAgent(session, slug);
  return mint(
    { workspaceId: workspace.id, actorType: "member", actorId: session.userId },
    agent,
    options,
  );
}

export async function setConsoleRole(
  session: MemberSession,
  slug: string,
  role: "admin" | "agent",
): Promise<{ role: "admin" | "agent" }> {
  const { workspace, agent } = await adminAgent(session, slug);
  if (agent.role !== role) {
    const [change, audit] = roleChange(
      { workspaceId: workspace.id, actorType: "member", actorId: session.userId },
      agent,
      role,
    );
    await atomic([change, audit]);
  }
  return { role };
}

export async function revokeConsoleKey(
  session: MemberSession,
  slug: string,
  keyId: string,
): Promise<ApiKeyInfo> {
  const { workspace, agent } = await adminAgent(session, slug);
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.workspaceId, workspace.id),
        eq(apiKeys.agentId, agent.id),
        eq(apiKeys.id, keyId),
      ),
    )
    .limit(1);
  if (!row) throw new ApiProblem(404, "not_found", "Not found");
  if (row.revokedAt) return toKeyInfo(row);
  const revokedAt = new Date();
  await atomic([
    db
      .update(apiKeys)
      .set({ revokedAt })
      .where(
        and(
          eq(apiKeys.workspaceId, workspace.id),
          eq(apiKeys.id, keyId),
          isNull(apiKeys.revokedAt),
        ),
      ),
    auditEntry(
      { workspaceId: workspace.id, actorType: "member", actorId: session.userId },
      "api_key.revoked",
      "api_key",
      keyId,
      revokedAt,
    ),
  ]);
  return toKeyInfo({ ...row, revokedAt });
}
