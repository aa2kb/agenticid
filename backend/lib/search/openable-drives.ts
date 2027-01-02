import { drives } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { rolesFor } from "../drive/roles-for";
import type { ItemContext } from "../items/context";
import { askingAgents } from "./asking-agents";

/** The drives the asker may open now: their own private drive and every shared drive they have a role on. */
export async function openableDrives(ctx: ItemContext, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select()
    .from(drives)
    .where(and(eq(drives.workspaceId, ctx.workspaceId), inArray(drives.id, ids)));
  const agents = await askingAgents(ctx);
  const mine = new Set(agents.map((who) => who.agentId));
  const own = rows.filter((drive) => drive.kind === "private" && mine.has(drive.ownerAgentId));
  const openable = new Set(own.map((drive) => drive.id));
  let pending = rows.filter((drive) => drive.kind !== "private");
  for (const who of agents) {
    if (pending.length === 0) break;
    const roles = await rolesFor(who, pending);
    for (const drive of pending) if (roles.has(drive.id)) openable.add(drive.id);
    pending = pending.filter((drive) => !openable.has(drive.id));
  }
  return openable;
}
