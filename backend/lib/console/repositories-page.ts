import type { User } from "@schema";

import type { Console } from "@/lib/console/types";

import { liveConsole } from "../console";
import { workspaceForOrg } from "../workspaces";

/** Repositories: what the person owns and what is shared with them; the data loads from /api/repos as that person. */
export async function repositoriesPage(
  user: User,
  orgId: string | null,
): Promise<{ console: Console }> {
  return { console: await liveConsole(user, await workspaceForOrg(orgId)) };
}
