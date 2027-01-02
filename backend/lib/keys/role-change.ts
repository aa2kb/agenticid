import { agents } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { ApiProblemError } from "../api/problem";

/** The agent whose key or role changes. */
export type KeyTarget = Pick<typeof agents.$inferSelect, "id" | "status" | "role">;

/** The statements that give an active agent another role, which applies to all its keys at once. */
export function roleChange(
  author: Author,
  agent: KeyTarget,
  { role, at }: { role: KeyTarget["role"]; at: Date },
): SQLWrapper[] {
  if (agent.status !== "active") {
    throw new ApiProblemError(409, "agent_not_active", "Choose an active agent");
  }
  return [
    db
      .update(agents)
      .set({ role })
      .where(and(eq(agents.workspaceId, author.workspaceId), eq(agents.id, agent.id))),
    auditEntry(author, `agent.role_${role}`, "agent", agent.id, at),
  ];
}
