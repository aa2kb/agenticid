import {
  workspaces,
  workspaceAddressChanges as changes,
  workspaceReservations as reservations,
} from "@schema";
import { and, desc, eq } from "void/db";

import { slugError } from "@/lib/workspace/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { forbidden } from "../api/forbidden";
import { ApiProblem, notFound } from "../api/problem";
import { logFailure } from "../log-failure";
import { prepareRename } from "../mail/prepare-rename";
import type { Caller } from "../teams/caller";

const DAY = 86_400_000;
const impact =
  "All agent email addresses change. Mail sent to the previous addresses will stop arriving. Existing messages and keys stay with the workspace.";

export async function availability(
  input: string,
): Promise<{ slug: string; available: boolean; reason: string | null }> {
  const slug = input.trim().toLowerCase();
  let reason = slugError(slug);
  if (!reason) {
    const [taken, retired, reserved] = await Promise.all([
      db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.slug, slug)).limit(1),
      db.select({ id: changes.previous }).from(changes).where(eq(changes.previous, slug)).limit(1),
      db
        .select({ id: reservations.slug })
        .from(reservations)
        .where(eq(reservations.slug, slug))
        .limit(1),
    ]);
    if (retired.length > 0 || reserved.length > 0) reason = "That address is reserved";
    else if (taken.length > 0) reason = "That address is taken";
  }
  return { slug, available: !reason, reason };
}

export async function address(caller: Caller) {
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
  const next = last ? last.at.getTime() + DAY : 0;
  return {
    ...row,
    impact,
    canEdit: Boolean(caller.keyAdmin),
    nextAllowedAt: next > now ? new Date(next).toISOString() : null,
    serverTime: new Date(now).toISOString(),
  };
}

export async function rename(
  caller: Caller,
  input: { slug: string; currentSlug: string; confirm: true },
) {
  if (!caller.keyAdmin) throw forbidden();
  const check = async () => {
    const state = await address(caller);
    if (state.nextAllowedAt) {
      const { nextAllowedAt, serverTime } = state;
      return {
        nextAllowedAt,
        serverTime,
        error: {
          code: "address_cooldown",
          message: `Next address change allowed at ${nextAllowedAt}`,
        },
      };
    }
    if (input.currentSlug !== state.slug) {
      throw new ApiProblem(409, "address_changed", "Review the current address and confirm again");
    }
    const { reason } = await availability(input.slug);
    if (reason === "That address is taken") throw new ApiProblem(409, "slug_taken", reason);
    if (reason) throw new ApiProblem(400, "invalid_slug", reason);
    return null;
  };
  const cooldown = await check();
  if (cooldown) return cooldown;
  const retire = await prepareRename(caller.workspaceId, input.slug);
  const at = new Date();
  try {
    // A trigger checks the old address and deadline again inside the write transaction.
    await atomic([
      db.insert(changes).values({
        previous: input.currentSlug,
        workspaceId: caller.workspaceId,
        slug: input.slug,
        changedAt: at,
      }),
      auditEntry(caller, "workspace.address_changed", "workspace", caller.workspaceId, at),
    ]);
  } catch (error) {
    const raced = await check();
    if (raced) return raced;
    throw error;
  }
  await retire?.().catch(logFailure("Old mailbox rules awaiting cleanup"));
  return address(caller);
}
