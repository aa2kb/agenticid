import type { AgentCreation } from "@/lib/console/types";

import { ADMIN_ROLE } from "../session-claims";
import type { Workspace } from "../workspaces";

/** Whether this person may add an agent, and the fixed end of its address; null without a workspace. */
export const creationFor = (
  workspace: Workspace | null,
  orgRole: string | null,
): AgentCreation | null =>
  workspace && {
    allowed: orgRole === ADMIN_ROLE,
    suffix: `.${workspace.slug}@${workspace.mailDomain}`,
  };
