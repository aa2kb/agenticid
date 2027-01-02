/**
 * A new agent with its mail address: agent, mailbox and audit entry together, or nothing. The console and /v1 both
 * write through here, so the agent limit holds for both.
 */
import { agents, agentTeamMembers, agentTeams, mailboxes, workspaces } from "@schema";
import { and, count, eq, inArray, sql } from "void/db";

import { randomAvatar } from "@/lib/agent/avatar";
import { AGENT_LIMIT } from "@/lib/agent/rules";
import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import type { AgentInput } from "../api/schemas";
import { newId } from "../ids";
import type { Actor } from "../keys/actor";
import { configuredRoutes as routing } from "../mail/configured-routes";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { recordTeam } from "../teams/record-team";
import { atomic } from "../transaction";
import { auditEntry } from "./audit-entry";
import type { Author } from "./audit-entry";
import { assertManager } from "./manager-check";
import { getAgent } from "./read";
import type { ApiAgent } from "./read";

/** Where a new agent goes, and who is recorded as adding it: an agent with a key, or a member in the console. */
export type Creator = Author & { workspaceSlug: string; mailDomain: string };

async function slugTaken(workspaceId: string, slug: string): Promise<boolean> {
  const rows = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  return rows.length > 0;
}

/** Every agent counts, deactivated included: it still holds its address and mailbox. */
async function atAgentLimit(workspaceId: string): Promise<boolean> {
  const [row] = await db
    .select({ total: count() })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId));
  return (row?.total ?? 0) >= AGENT_LIMIT;
}

const taken = () => new ApiProblem(409, "slug_taken", "slug is already used in this workspace");

/** The teams a new agent joins: active custom teams of this workspace (All Agents needs no entry). */
async function joinableTeams(workspaceId: string, teamIds: string[]): Promise<string[]> {
  const wanted = [...new Set(teamIds)];
  if (wanted.length === 0) return [];
  const rows = await db
    .select({ id: agentTeams.id, kind: agentTeams.kind, status: agentTeams.status })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, wanted)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const id of wanted) {
    const row = byId.get(id);
    if (!row) {
      throw new ApiProblem(422, "invalid_team", `teamIds: ${id} is not a team of this workspace`);
    }
    if (row.status === "archived") {
      throw new ApiProblem(422, "team_archived", `teamIds: ${id} is archived; restore it first`);
    }
  }
  return wanted.filter((id) => byId.get(id)?.kind === "custom");
}

export async function writeAgent(
  creator: Creator,
  {
    slug,
    displayName,
    title,
    team,
    managerId,
    teamIds = [],
    avatar,
    canCreateTeams = true,
  }: AgentInput,
): Promise<{ id: string; address: string }> {
  const { workspaceId } = creator;
  // A soft cap: requests at the same moment can pass it by one or two.
  if (await atAgentLimit(workspaceId)) {
    throw new ApiProblem(409, "agent_limit", `A workspace can have ${AGENT_LIMIT} agents`);
  }
  if (await slugTaken(workspaceId, slug)) throw taken();
  if (managerId) await assertManager(workspaceId, managerId);
  const joining = await joinableTeams(workspaceId, teamIds);
  await ensureAllAgents(workspaceId);
  const picked = {
    ...randomAvatar(Math.random),
    ...Object.fromEntries(Object.entries(avatar ?? {}).filter(([, v]) => v)),
  };
  const id = newId("ag");
  const mailboxId = newId("mb");
  const routes = routing();
  if (routes) {
    const box = {
      id: mailboxId,
      address: `${slug}.${creator.workspaceSlug}@${creator.mailDomain}`,
    };
    await routes.ensure(box, await routes.list());
  }
  // Resolve the current suffix inside the insert, serialized with any concurrent rename.
  const address = sql`(SELECT ${slug} || '.' || slug || '@' || mail_domain FROM ${workspaces} WHERE id = ${workspaceId} ${routes ? sql`AND slug = ${creator.workspaceSlug} AND mail_domain = ${creator.mailDomain}` : sql``})`;
  const createdAt = new Date();
  const detail = { via: "agent_created" };
  const joined = { action: "member_added", subjectAgentId: id, detail, at: createdAt };
  try {
    await atomic([
      db.insert(agents).values({
        id,
        workspaceId,
        slug,
        displayName,
        title,
        team,
        managerId,
        canCreateTeams,
        avatarShape: picked.shape,
        avatarEyes: picked.eyes,
        avatarColor: picked.color,
        createdAt,
      }),
      db.insert(mailboxes).values({ id: mailboxId, workspaceId, agentId: id, address, createdAt }),
      auditEntry(creator, "agent.created", "agent", id, createdAt),
      ...joining.flatMap((teamId) => [
        db
          .insert(agentTeamMembers)
          .values({ workspaceId, teamId, agentId: id, role: "member", createdAt }),
        ...recordTeam(creator, { ...joined, teamId }),
      ]),
    ]);
  } catch (error) {
    // Two requests for one slug at the same moment: the unique columns rejected the second.
    if (await slugTaken(workspaceId, slug)) throw taken();
    throw error;
  }
  const [mailbox] = await db
    .select({ address: mailboxes.address })
    .from(mailboxes)
    .where(and(eq(mailboxes.workspaceId, workspaceId), eq(mailboxes.agentId, id)))
    .limit(1);
  return { id, address: mailbox!.address };
}

export async function createAgent(actor: Actor, input: AgentInput): Promise<ApiAgent> {
  const { workspaceId, workspaceSlug, mailDomain, agentId } = actor;
  const { id } = await writeAgent(
    { workspaceId, workspaceSlug, mailDomain, actorType: "agent", actorId: agentId },
    input,
  );
  return getAgent(actor, id);
}
