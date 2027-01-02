import type { Actor } from "../keys/actor";
/**
 * Who is acting on teams. Agent keys act as themselves; a key with `agents:write` is also a workspace admin. The
 * console's signed-in person is a workspace admin (org:admin) or a read-only member and acts as no agent.
 */
import { isManager } from "../keys/is-manager";

export type Caller = {
  workspaceId: string;
  workspaceSlug: string;
  mailDomain: string;
  /** The acting agent; null for a person in the console. */
  agentId: string | null;
  /** May administer every team of the workspace. */
  admin: boolean;
  /** May see every team and its activity (admins, and the console's read-only members). */
  readAll: boolean;
  keyAdmin?: boolean;
  actorType: "agent" | "member";
  actorId: string;
};

/** The agent of a key as a caller. */
export const callerForActor = (actor: Actor): Caller => ({
  workspaceId: actor.workspaceId,
  workspaceSlug: actor.workspaceSlug,
  mailDomain: actor.mailDomain,
  agentId: actor.agentId,
  admin: isManager(actor),
  readAll: isManager(actor) || actor.role === "admin",
  keyAdmin: actor.role === "admin",
  actorType: "agent",
  actorId: actor.agentId,
});
