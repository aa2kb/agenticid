import type { SQLWrapper } from "drizzle-orm";

import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { Who } from "./access";
import { eventInsert } from "./event-insert";
import { lastOwner } from "./last-owner";

type AccessChange = {
  databaseId: string;
  /** The write to the grants themselves. */
  write: SQLWrapper;
  audit: string;
  action: string;
  detail: string;
  at: Date;
};

/** Whether the trigger that keeps an Owner on every database refused the write. */
function isLastOwner(error: unknown): boolean {
  if (!(error instanceof Error)) return String(error).includes("last_owner");
  return error.message.includes("last_owner") || String(error.cause).includes("last_owner");
}

/** Writes a change of who has access, with its audit entry and its event, in one transaction. */
export async function saveAccess(who: Who, change: AccessChange): Promise<void> {
  const { action, at, audit, databaseId, detail, write } = change;
  const { workspaceId, agentId: actorId } = who;
  const author = { workspaceId, actorType: "agent", actorId } as const;
  try {
    await atomic([
      write,
      auditEntry(author, audit, "database", databaseId, at),
      eventInsert(who, { databaseId, action, detail }, at),
    ]);
  } catch (error) {
    throw isLastOwner(error) ? lastOwner() : error;
  }
}
