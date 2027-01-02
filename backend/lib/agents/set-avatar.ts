import { agents } from "@schema";
import { and, eq } from "void/db";

import type { Avatar } from "@/lib/agent/avatar";
import { isColor } from "@/lib/agent/is-color";
import { isEyes } from "@/lib/agent/is-eyes";
import { isShape } from "@/lib/agent/is-shape";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import type { Caller } from "../teams/caller";
import { auditEntry } from "./audit-entry";
import { canEditAvatar } from "./can-edit-avatar";
import { getAgentByRef } from "./get-agent-by-ref";
import type { ApiAgent } from "./to-api-agent";

/** The parts of a look to change. */
type AvatarChange = { [Part in keyof Avatar]?: Avatar[Part] | undefined };

function assertEditable(caller: Caller, agent: ApiAgent): void {
  if (!canEditAvatar(caller, agent)) {
    throw new ApiProblemError(
      403,
      "forbidden",
      "Only the agent itself or a workspace admin can change its avatar",
    );
  }
  if (agent.status === "deactivated") {
    throw new ApiProblemError(409, "agent_deactivated", "A deactivated agent cannot be changed");
  }
}

/** The look after the change: what is left out keeps its value. */
function changedLook(avatar: Avatar, change: AvatarChange): Avatar {
  const look = {
    shape: change.shape ?? avatar.shape,
    eyes: change.eyes ?? avatar.eyes,
    color: change.color ?? avatar.color,
  };
  if (!isShape(look.shape) || !isEyes(look.eyes) || !isColor(look.color)) {
    throw new ApiProblemError(400, "invalid_request", "Unknown shape, eyes or color");
  }
  return look;
}

/** Saves a new look for an agent, for the agent itself or a workspace admin. */
export async function setAvatar(
  caller: Caller,
  ref: string,
  change: AvatarChange,
): Promise<ApiAgent> {
  const agent = await getAgentByRef(caller, ref);
  assertEditable(caller, agent);
  const { shape, eyes, color } = changedLook(agent.avatar, change);
  await atomic([
    db
      .update(agents)
      .set({ avatarShape: shape, avatarEyes: eyes, avatarColor: color })
      .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.id, agent.id))),
    auditEntry(caller, "agent.avatar_changed", "agent", agent.id),
  ]);
  return getAgentByRef(caller, agent.id);
}
