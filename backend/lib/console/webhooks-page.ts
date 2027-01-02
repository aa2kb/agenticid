import type { User } from "@schema";

import type { Console } from "@/lib/console/types";

import { liveConsole } from "../console";
import { workspaceForOrg } from "../workspaces";

/** Webhooks and Search: only the console around them; each loads its own data. */
export async function webhooksPage(
  user: User,
  orgId: string | null,
): Promise<{ console: Console }> {
  const workspace = await workspaceForOrg(orgId);
  return { console: await liveConsole(user, workspace) };
}
