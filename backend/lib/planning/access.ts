/**
 * Whose calendar or tasks a call is about, and whether the caller may read or change them.
 *
 * Every Calendar and Tasks call is about one agent, the subject: `agent` (id or slug), else the calling agent.
 * - The subject itself reads and changes its own calendar and lists.
 * - A workspace admin (manager key, or the console's admin) reads and changes any agent's.
 * - The console's read-only members read any agent's and change nothing.
 * - Any other agent is refused (403) for another agent's calendar or lists.
 * What an agent may open (an invitation it received, a list shared with its team) is decided per record, from the subject.
 */
import { agents } from "@schema";
import { and, eq, or } from "void/db";

import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import type { Caller } from "../teams/caller";

export type Subject = {
  id: string;
  slug: string;
  name: string;
  status: "active" | "suspended" | "deactivated";
  /** The caller is this agent. */
  self: boolean;
  /** The caller may change things for this agent (itself, or a workspace admin). */
  write: boolean;
};

export async function resolveSubject(
  caller: Caller,
  ref: string | undefined,
  intent: "read" | "write",
): Promise<Subject> {
  const wanted = ref?.trim() || caller.agentId;
  if (!wanted) {
    throw new ApiProblem(400, "agent_required", "Choose the agent: send agent=<id or slug>");
  }
  const [row] = await db
    .select({ id: agents.id, slug: agents.slug, name: agents.displayName, status: agents.status })
    .from(agents)
    .where(
      and(
        eq(agents.workspaceId, caller.workspaceId),
        or(eq(agents.id, wanted), eq(agents.slug, wanted)),
      ),
    )
    .limit(1);
  const self = Boolean(row) && row!.id === caller.agentId;
  // An unknown agent and an agent the caller may not open look the same to a worker agent.
  if (!row) {
    throw new ApiProblem(
      caller.admin || caller.readAll ? 404 : 403,
      caller.admin || caller.readAll ? "not_found" : "forbidden",
      caller.admin || caller.readAll
        ? "Not found"
        : "You can only open your own calendar and tasks",
    );
  }
  const write = self || caller.admin;
  if (!write && !caller.readAll) {
    throw new ApiProblem(403, "forbidden", "You can only open your own calendar and tasks");
  }
  if (intent === "write") {
    if (!write) {
      throw new ApiProblem(
        403,
        "forbidden",
        "This is read-only: only the agent itself or a workspace admin can change it",
      );
    }
    if (row.status !== "active") {
      throw new ApiProblem(409, "agent_inactive", "This agent is not active");
    }
  }
  return { id: row.id, slug: row.slug, name: row.name, status: row.status, self, write };
}

/** An agent of the workspace as a small reference, or null. */
export type AgentRef = { id: string; slug: string; name: string };
