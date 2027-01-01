import { calendarGuests } from "@schema";
import { inArray } from "void/db";

import { db } from "@/server/database";

import type { Delivery } from "./mail-guests";

/** Writes what `mailGuests` reported onto the guests (a cancellation leaves nothing to record: the guest is gone). */
export async function recordDelivery(outcome: ReadonlyMap<string, Delivery>): Promise<void> {
  for (const delivery of new Set(outcome.values())) {
    const reached = [...outcome].filter(([, reported]) => reported === delivery);
    const ids = reached.map(([id]) => id);
    await db.update(calendarGuests).set({ delivery }).where(inArray(calendarGuests.id, ids));
  }
}
