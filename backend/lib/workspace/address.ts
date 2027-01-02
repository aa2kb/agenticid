import { workspaceAddressChanges as changes, workspaces } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { Caller } from "../teams/caller";

/** A workspace changes its address at most once in this many milliseconds. */
const COOLDOWN_MS = 86_400_000;
const IMPACT =
  "All agent email addresses change. Mail sent to the previous addresses will stop arriving. Existing messages and keys stay with the workspace.";

/** The address of a workspace, what changing it does and when the next change is allowed. */
export type WorkspaceAddress = {
  slug: string;
  mailDomain: string;
  impact: string;
  canEdit: boolean;
  nextAllowedAt: string | null;
  serverTime: string;
};

/** The address of the caller's workspace. Refused when the workspace is not active. */
export async function address(caller: Caller): Promise<WorkspaceAddress> {
  const [[row], [last]] = await Promise.all([
    db
      .select({ slug: workspaces.slug, mailDomain: workspaces.mailDomain })
      .from(workspaces)
      .where(and(eq(workspaces.id, caller.workspaceId), eq(workspaces.status, "active")))
      .limit(1),
    db
      .select({ at: changes.changedAt })
      .from(changes)
      .where(eq(changes.workspaceId, caller.workspaceId))
      .orderBy(desc(changes.changedAt))
      .limit(1),
  ]);
  if (!row) throw notFound();
  const now = Date.now();
  const next = last ? last.at.getTime() + COOLDOWN_MS : 0;
  return {
    ...row,
    impact: IMPACT,
    canEdit: Boolean(caller.keyAdmin),
    nextAllowedAt: next > now ? new Date(next).toISOString() : null,
    serverTime: new Date(now).toISOString(),
  };
}
