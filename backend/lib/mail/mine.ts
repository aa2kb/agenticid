import { messages } from "@schema";
import type { SQL } from "void/db";
import { and, eq } from "void/db";

import type { Actor } from "../keys/actor";

/** Matches the mail of the key's workspace and agent, or of the agent an admin reads. Other mail is simply not found. */
export const mine = (actor: Actor): SQL | undefined =>
  and(
    eq(messages.workspaceId, actor.workspaceId),
    eq(messages.agentId, actor.readAgentId ?? actor.agentId),
  );
