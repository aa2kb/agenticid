import { clerkDirectory } from "@schema";
import { eq } from "void/db";
import { env } from "void/env";

import { db } from "@/server/database";

/** Keep the previous membership source until BOTH a verified delivery and a complete snapshot have committed. */
export async function directoryReady(): Promise<boolean> {
  if (!env.CLERK_INSTANCE_ID) return false;
  const [row] = await db
    .select()
    .from(clerkDirectory)
    .where(eq(clerkDirectory.instanceId, env.CLERK_INSTANCE_ID));
  return Boolean(row?.receivedAt && row.reconciledAt);
}
