import { agents } from "@schema";
import { and, eq, inArray } from "void/db";

import type { Avatar } from "@/lib/agent/avatar";
import { db } from "@/server/database";

import { avatarColumn } from "../workspace/sharing";

export type AgentLite = {
  avatar: Avatar;
  id: string;
  slug: string;
  displayName: string;
  status: "active" | "suspended" | "deactivated";
};

/** Agents of the workspace by id (unknown ids are simply missing). */
export async function agentsById(
  workspaceId: string,
  ids: string[],
): Promise<Map<string, AgentLite>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return new Map();
  const found = await db
    .select({
      id: agents.id,
      slug: agents.slug,
      displayName: agents.displayName,
      status: agents.status,
      avatar: avatarColumn,
    })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, wanted)));
  return new Map(found.map((agent) => [agent.id, agent]));
}
