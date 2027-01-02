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

import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import type { Caller } from "../teams/caller";

export type Subject = {
  id: string;
  slug: string;
  name: string;
  /** The caller may change things for this agent (itself, or a workspace admin). */
  write: boolean;
};
type Found = {
  id: string;
  slug: string;
  name: string;
  status: typeof agents.$inferSelect.status;
};

const notYours = (): ApiProblemError =>
  new ApiProblemError(403, "forbidden", "You can only open your own calendar and tasks");

/** An unknown agent and an agent the caller may not open look the same to a worker agent. */
async function findAgent(caller: Caller, ref: string): Promise<Found> {
  const [found] = await db
    .select({ id: agents.id, slug: agents.slug, name: agents.displayName, status: agents.status })
    .from(agents)
    .where(
      and(eq(agents.workspaceId, caller.workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))),
    )
    .limit(1);
  if (found) return found;
  throw caller.admin || caller.readAll ? notFound() : notYours();
}

function requireChange({ status }: Found, { write }: Subject): void {
  if (!write) {
    throw new ApiProblemError(
      403,
      "forbidden",
      "This is read-only: only the agent itself or a workspace admin can change it",
    );
  }
  if (status !== "active") {
    throw new ApiProblemError(409, "agent_inactive", "This agent is not active");
  }
}

/** The agent a call is about, when the caller may read (or change) its calendar and tasks. */
export async function resolveSubject(
  caller: Caller,
  ref: string | undefined,
  intent: "read" | "write",
): Promise<Subject> {
  const named = ref?.trim() ?? "";
  const wanted = named === "" ? caller.agentId : named;
  if (!wanted) {
    throw new ApiProblemError(400, "agent_required", "Choose the agent: send agent=<id or slug>");
  }
  const agent = await findAgent(caller, wanted);
  const write = caller.admin || agent.id === caller.agentId;
  if (!write && !caller.readAll) throw notYours();
  const subject = { id: agent.id, slug: agent.slug, name: agent.name, write };
  if (intent === "write") requireChange(agent, subject);
  return subject;
}
