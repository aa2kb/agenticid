import type { CloudContext } from "void";

import type { AgentRef } from "@/lib/console/types";

import { liveConsole } from "./console";
import { creationFor } from "./console/creation-for";
import { actingAgent } from "./console/shell/acting-agent";
import { shellProps } from "./console/shell/shell-props";
import type { ShellProps } from "./console/shell/shell-screens";
import { ADMIN_ROLE } from "./session-claims";
import { workspaceForOrg } from "./workspaces";
import type { Workspace } from "./workspaces";

const SCREENS =
  /^\/(?:agents(?:\/[^/]+)?|inbox|settings|keys|org-chart|webhooks|search|drive|calendar|tasks|databases|items\/.+|repositories(?:\/[^/]+)?)?$/;
const ACTING = /^\/(?:drive|calendar|tasks|databases|items)(?:\/|$)/;

/** Only the screens that need an acting agent choose one. The directory loads separately. */
async function actorOn(
  path: string,
  workspace: Workspace | null,
  slug: string | undefined,
): Promise<AgentRef | null> {
  if (!workspace || !ACTING.test(path)) return null;
  return (await actingAgent(workspace.id, slug)) ?? null;
}

/** The screen at `path` without its data, for a signed-in person; null when there is no such screen. */
export async function consoleShell(c: CloudContext, path: string): Promise<ShellProps | null> {
  const user = c.get("currentUser");
  if (!user || !SCREENS.test(path)) return null;
  const workspace = await workspaceForOrg(c.get("orgId"));
  const role = c.get("orgRole");
  const query = c.req.query();
  const actor = await actorOn(path, workspace, query.agent);
  const console = await liveConsole(user, workspace, actor ? [actor] : []);
  return shellProps(path, {
    console: { ...console, progressive: workspace !== null },
    agent: actor?.slug ?? null,
    admin: role === ADMIN_ROLE,
    creation: creationFor(workspace, role),
    query,
    param: (name) => c.req.param(name),
  });
}
