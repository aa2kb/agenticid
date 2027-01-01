/** Agents of the caller's workspace, as the API returns them. Every query is scoped by that workspace. */
import { agents, mailboxes } from "@schema";
import { and, asc, eq, or } from "void/db";

import { isColor } from "@/lib/agent/avatar";
import type { Avatar } from "@/lib/agent/avatar";
import { db } from "@/server/database";

import { notFound } from "../api/problem";
import type { Actor } from "../keys/actor";

const columns = {
  id: agents.id,
  slug: agents.slug,
  displayName: agents.displayName,
  title: agents.title,
  team: agents.team,
  managerId: agents.managerId,
  status: agents.status,
  permissions: agents.permissions,
  role: agents.role,
  canCreateTeams: agents.canCreateTeams,
  avatarShape: agents.avatarShape,
  avatarEyes: agents.avatarEyes,
  avatarColor: agents.avatarColor,
  createdAt: agents.createdAt,
  address: mailboxes.address,
};

const select = () =>
  db
    .select(columns)
    .from(agents)
    .leftJoin(
      mailboxes,
      and(
        eq(mailboxes.workspaceId, agents.workspaceId),
        eq(mailboxes.agentId, agents.id),
        eq(mailboxes.status, "active"),
      ),
    );

type Row = Awaited<ReturnType<typeof select>>[number];

export type ApiAgent = Omit<
  Row,
  "permissions" | "createdAt" | "address" | "avatarShape" | "avatarEyes" | "avatarColor"
> & {
  address: string | null;
  manager: boolean;
  avatar: Avatar;
  createdAt: string;
};

const toApi = ({
  permissions,
  createdAt,
  avatarShape,
  avatarEyes,
  avatarColor,
  ...row
}: Row): ApiAgent => ({
  ...row,
  manager: permissions === "agents:write",
  avatar: {
    shape: avatarShape as Avatar["shape"],
    eyes: avatarEyes as Avatar["eyes"],
    color: isColor(avatarColor) ? avatarColor : "blue",
  },
  createdAt: createdAt.toISOString(),
});

export async function listAgents(actor: Actor): Promise<ApiAgent[]> {
  const rows = await select()
    .where(eq(agents.workspaceId, actor.workspaceId))
    .orderBy(asc(agents.slug));
  return rows.map(toApi);
}

/** Throws the same 404 for an id that does not exist and one of another workspace. */
export async function getAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const [row] = await select()
    .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, agentId)))
    .limit(1);
  if (!row) throw notFound();
  return toApi(row);
}

/** An agent by id or by slug (the console and the CLI say slug), or the same 404. */
export async function getAgentByRef(
  actor: Pick<Actor, "workspaceId">,
  ref: string,
): Promise<ApiAgent> {
  const [row] = await select()
    .where(
      and(eq(agents.workspaceId, actor.workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))),
    )
    .limit(1);
  if (!row) throw notFound();
  return toApi(row);
}
