import {
  workspaceAddressChanges as changes,
  workspaceReservations as reservations,
  workspaces,
} from "@schema";
import { eq } from "void/db";

import { slugError } from "@/lib/workspace/slug-error";
import { db } from "@/server/database";

/** Whether a workspace could take an address, and if not, why. */
export type Availability = { slug: string; available: boolean; reason: string | null };

/** The reason no workspace may take an address that is allowed by its spelling, or null when it is free. */
async function takenReason(slug: string): Promise<string | null> {
  const [taken, retired, reserved] = await Promise.all([
    db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.slug, slug)).limit(1),
    db.select({ id: changes.previous }).from(changes).where(eq(changes.previous, slug)).limit(1),
    db
      .select({ id: reservations.slug })
      .from(reservations)
      .where(eq(reservations.slug, slug))
      .limit(1),
  ]);
  if (retired.length > 0 || reserved.length > 0) return "That address is reserved";
  return taken.length > 0 ? "That address is taken" : null;
}

/** Checks a wanted address against the naming rules, the workspaces and every address used before. */
export async function availability(input: string): Promise<Availability> {
  const slug = input.trim().toLowerCase();
  const reason = slugError(slug) ?? (await takenReason(slug));
  return { slug, available: reason === null, reason };
}
