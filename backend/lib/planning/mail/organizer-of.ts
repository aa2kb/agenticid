import { workspaces } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import type { Actor } from "../../keys/actor";
import { MAIL_SELF } from "../../keys/scopes";
import { agentsById } from "../../teams/agents-by-id";
import type { Caller } from "../../teams/caller";

/** The organizer as the sender of its invitations, whoever makes the change. */
export type Organizer = { actor: Actor; name: string | undefined };

/** The agent that organizes an event, ready to send mail from its own mailbox and nothing else. */
export async function organizerOf(caller: Caller, agentId: string): Promise<Organizer> {
  const { workspaceId } = caller;
  const [workspace] = await db
    .select({ slug: workspaces.slug, mailDomain: workspaces.mailDomain })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const people = await agentsById(workspaceId, [agentId]);
  return {
    name: people.get(agentId)?.displayName,
    actor: {
      workspaceId,
      workspaceSlug: workspace?.slug ?? caller.workspaceSlug,
      mailDomain: workspace?.mailDomain ?? caller.mailDomain,
      agentId,
      keyId: "",
      scopes: [MAIL_SELF],
    },
  };
}
