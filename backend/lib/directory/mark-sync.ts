import { clerkDirectory } from "@schema";

import type { DirectoryTx } from "./directory-write";

/** Note that a verified delivery arrived, or that a complete snapshot was applied. */
export async function markSync(
  tx: DirectoryTx,
  instanceId: string,
  field: "receivedAt" | "reconciledAt",
): Promise<void> {
  const change = { [field]: new Date() };
  await tx
    .insert(clerkDirectory)
    .values({ instanceId, ...change })
    .onConflictDoUpdate({ target: clerkDirectory.instanceId, set: change });
}
