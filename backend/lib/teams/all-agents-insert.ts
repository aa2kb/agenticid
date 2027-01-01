import { agentTeams } from "@schema";
import type { SQLWrapper } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

/** The insert of a workspace's All Agents team; repeating it changes nothing (one per workspace, stable id). */
export const allAgentsInsert = (
  workspaceId: string,
  at = new Date(),
): PromiseLike<unknown> & SQLWrapper =>
  db
    .insert(agentTeams)
    .values({
      id: allAgentsId(workspaceId),
      workspaceId,
      name: ALL_AGENTS_NAME,
      nameKey: ALL_AGENTS_NAME.toLowerCase(),
      description: "Every active agent of the workspace, automatically.",
      kind: "all_agents",
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing();
