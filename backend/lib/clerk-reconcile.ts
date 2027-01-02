import type { ClerkClient } from "@clerk/backend";
import { logger } from "void/log";

import { clerkClient } from "./clerk/clerk-client";
import { stageDirectory } from "./clerk/stage-directory";
import { closeMemberships } from "./directory/close-memberships";
import { deleteUser } from "./directory/delete-user";
import { directoryWrite } from "./directory/directory-write";
import { markSync } from "./directory/mark-sync";
import { putMember } from "./directory/put-member";
import { putOrg } from "./directory/put-org";
import { putUser } from "./directory/put-user";

/** Confirm missing directory records before applying a snapshot. Newer webhook revisions win. */
export async function reconcile(
  instanceId: string,
  api: ClerkClient = clerkClient(),
): Promise<void> {
  const started = new Date();
  const closure = { clerkUpdatedAt: started, deletedAt: started };
  const { profiles, groups, gone, closed, active, removed } = await stageDirectory(api);
  const orphaned = await directoryWrite(async (tx) => {
    for (const id of gone) await deleteUser(tx, id, started);
    for (const id of closed) await putOrg(tx, { id, name: "", ...closure });
    for (const row of removed) await putMember(tx, { ...row, ...closure });
    for (const person of profiles) await putUser(tx, person);
    for (const { id, name, updatedAt } of groups) {
      await putOrg(tx, { id, name, clerkUpdatedAt: new Date(updatedAt), deletedAt: null });
    }
    for (const row of active) await putMember(tx, row);
    // Repairs memberships left open by an organization deletion that was processed earlier.
    const count = await closeMemberships(tx);
    await markSync(tx, instanceId, "reconciledAt");
    return count;
  });
  logger.info("Clerk reconciliation complete", {
    users: profiles.length,
    organizations: groups.length,
    memberships: active.length,
    removed: gone.length + closed.length + removed.length,
    orphaned,
  });
}
