import { workspaces } from "@schema";
import { db, eq } from "void/db";

import { sessionToken } from "../../../support/clerk";
import type { World } from "../../../support/teams-world";

type WorkspaceSession = {
  orgId: string;
  /** A console session with the given role in the workspace. */
  session: (rol: string) => string;
};

/** Gives a workspace its Clerk organization, so people can use it in the console. */
export async function workspaceSession({ workspaceId, suffix }: World): Promise<WorkspaceSession> {
  const orgId = `org_${suffix}`;
  await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, workspaceId));
  const session = (rol: string): string =>
    sessionToken({ sub: "user_controls", email: "owner@example.com", o: { id: orgId, rol } });
  return { orgId, session };
}
