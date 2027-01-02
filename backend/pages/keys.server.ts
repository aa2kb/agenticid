import { agents } from "@schema";
import { defineHandler } from "void";
import type { InferProps } from "void";
import { asc, eq } from "void/db";

import { liveConsole } from "@/server/console";
import { db } from "@/server/database";
import { requirePageUser, signedInUser } from "@/server/guards";
import { inventory } from "@/server/keys/inventory";
import { ADMIN_ROLE } from "@/server/session-claims";
import { workspaceForOrg } from "@/server/workspaces";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(requirePageUser, async (c) => {
  const workspace = await workspaceForOrg(c.get("orgId"));
  const console = await liveConsole(signedInUser(c), workspace);
  c.header("cache-control", "no-store");
  if (!workspace || c.get("orgRole") !== ADMIN_ROLE) return { console, access: null };
  const [people, keys] = await Promise.all([
    db
      .select({
        id: agents.id,
        slug: agents.slug,
        name: agents.displayName,
        status: agents.status,
        role: agents.role,
      })
      .from(agents)
      .where(eq(agents.workspaceId, workspace.id))
      .orderBy(asc(agents.slug)),
    inventory(workspace.id),
  ]);
  return { console, access: { people, keys } };
});
