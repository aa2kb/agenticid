import { clerkDirectory } from "@schema";
import { eq } from "void/db";
import { env } from "void/env";

import { DAY_MS } from "@/lib/console/stats";

import { reconcile } from "../clerk-reconcile";
import { db } from "../database";
import { closeMemberships } from "../directory/close-memberships";
import { directoryWrite } from "../directory/directory-write";

/** Runs every minute: compares everything with Clerk once a day, and repairs our own leftovers in between. */
export async function dailyDirectory(): Promise<void> {
  const id = env.CLERK_INSTANCE_ID;
  if (!id || !env.CLERK_WEBHOOK_SIGNING_SECRET) return;
  const [state] = await db.select().from(clerkDirectory).where(eq(clerkDirectory.instanceId, id));
  if (!state?.reconciledAt || Date.now() - state.reconciledAt.getTime() >= DAY_MS) {
    await reconcile(id);
    return;
  }
  // Between full runs, repair local leftovers without calling Clerk.
  await directoryWrite(async (tx) => closeMemberships(tx));
}
