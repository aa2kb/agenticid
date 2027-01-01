import { teamEvents } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { newId } from "../ids";

type TeamChange = {
  teamId: string;
  action: string;
  /** The agent the change is about, when there is one. */
  subjectAgentId?: string | undefined;
  detail: Record<string, unknown>;
  at: Date;
};

/** The team event and audit row of one change; add both to the batch of the change. */
export function recordTeam(author: Author, change: TeamChange): SQLWrapper[] {
  const { teamId, action, subjectAgentId, detail, at } = change;
  return [
    db.insert(teamEvents).values({
      id: newId("te"),
      workspaceId: author.workspaceId,
      teamId,
      actorType: author.actorType,
      actorId: author.actorId,
      action,
      subjectAgentId: subjectAgentId ?? "",
      detail: JSON.stringify(detail),
      createdAt: at,
    }),
    auditEntry(author, `team.${action}`, "team", teamId, at),
  ];
}
