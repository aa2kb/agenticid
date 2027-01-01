/**
 * Who is asking about an item. An agent key asks as that one agent. The console's signed-in person asks as themself: planning,
 * teams and mail answer to the person (workspace admin or read-only member), while Databases and Drive answer to an agent the
 * person may act as, so the resolver tries the agent the page already uses first, then the workspace's other active agents,
 * and keeps the first that may open the item. A person can already switch to any of those agents, so this opens nothing new.
 */
import { agents } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import type { Actor } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import type { Caller } from "../teams/caller";

export type ItemContext = {
  workspaceId: string;
  workspaceSlug: string;
  caller: Caller;
  /** The person (users.id) when the call comes from the console, else null. */
  userId: string | null;
  /** Who a new comment is from: the agent of a key, or the signed-in person. */
  me: { type: "agent" | "member"; id: string };
  console: boolean;
  /** The agent the call acts as first, if any. */
  agentId: string | null;
  /** Active agents to try, in order, for the kinds that are opened as an agent. */
  candidates(): Promise<string[]>;
};

const MAX_CANDIDATES = 60;

export function keyContext(actor: Actor, caller: Caller = callerForActor(actor)): ItemContext {
  return {
    workspaceId: actor.workspaceId,
    workspaceSlug: actor.workspaceSlug,
    // For a targeted read, evaluate private lists, teams and event invitations as the
    // selected agent. Keep actorId and me bound to the authenticated key for audit.
    caller: actor.readAgentId
      ? { ...caller, agentId: actor.readAgentId, admin: false, readAll: false, keyAdmin: false }
      : { ...caller, readAll: caller.admin },
    userId: null,
    me: { type: "agent", id: actor.agentId },
    console: false,
    agentId: actor.readAgentId ?? actor.agentId,
    candidates: async () => [actor.readAgentId ?? actor.agentId],
  };
}

/** The console's person: `actor.userId` is set, `actor.agentId` is the agent named by ?agent (or empty). */
export function consoleContext(actor: Actor, caller: Caller): ItemContext {
  const userId = actor.userId ?? caller.actorId;
  return {
    workspaceId: actor.workspaceId,
    workspaceSlug: actor.workspaceSlug,
    caller,
    userId,
    me: { type: "member", id: userId },
    console: true,
    agentId: actor.agentId || null,
    candidates: async () => {
      const rows = await db
        .select({ id: agents.id })
        .from(agents)
        .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.status, "active")))
        .orderBy(asc(agents.slug))
        .limit(MAX_CANDIDATES);
      const ids = rows.map((r) => r.id);
      return actor.agentId ? [actor.agentId, ...ids.filter((id) => id !== actor.agentId)] : ids;
    },
  };
}

/** The same questions for an activity viewer: the agent or person that is looking at a profile, with no extra agents to try. */
export function viewerContext(caller: Caller, workspaceSlug = ""): ItemContext {
  const userId = caller.actorType === "member" ? caller.actorId : null;
  return {
    workspaceId: caller.workspaceId,
    workspaceSlug,
    caller,
    userId,
    me: { type: caller.actorType, id: caller.actorId },
    console: caller.actorType === "member",
    agentId: caller.agentId,
    candidates: async () => (caller.agentId ? [caller.agentId] : []),
  };
}

/** Whether a refusal means "the item is not there for this asker". */
export const isMissing = (error: unknown): error is ApiProblem =>
  error instanceof ApiProblem && (error.status === 404 || error.status === 403);

/** Runs `fn` as each candidate agent in turn and keeps the first that gets through. Any other failure stops at once. */
export async function viaAgents<T>(
  ctx: ItemContext,
  fn: (
    who: { workspaceId: string; agentId: string; userId?: string },
    agentId: string,
  ) => Promise<T>,
): Promise<{ value: T; agentId: string }> {
  let refusal: ApiProblem | null = null;
  for (const agentId of await ctx.candidates()) {
    try {
      return {
        value: await fn(
          { workspaceId: ctx.workspaceId, agentId, ...(ctx.userId ? { userId: ctx.userId } : {}) },
          agentId,
        ),
        agentId,
      };
    } catch (error) {
      if (!isMissing(error)) throw error;
      refusal ??= error;
    }
  }
  throw new ApiProblem(404, "not_found", "Not found");
}
