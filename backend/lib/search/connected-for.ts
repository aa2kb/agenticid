import { env } from "void/env";

import { includesWorkspace } from "./workspace-scope";

/** Whether Cloudflare AI Search serves this workspace. Tests replace this function (tests/support/stores.ts). */
export function connectedFor(workspaceId: string): boolean {
  return includesWorkspace(env.AI_SEARCH_WORKSPACES, workspaceId);
}
