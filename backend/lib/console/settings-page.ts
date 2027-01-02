import type { User } from "@schema";

import type { Console, SettingsData } from "@/lib/console/types";

import { listAudit } from "../audit";
import { liveConsole } from "../console";
import { workspaceForOrg } from "../workspaces";
import { mailDomain } from "./mail-domain";

/** The domain and audit log are here. Live key management has its own admin-only page. */
export async function settingsPage(
  user: User,
  orgId: string | null,
): Promise<{ console: Console; settings: SettingsData }> {
  const workspace = await workspaceForOrg(orgId);
  const settings: SettingsData = {
    members: null,
    apiKeys: null,
    domain: workspace && mailDomain(workspace),
    audit: workspace ? await listAudit(workspace.id) : [],
  };
  return { console: await liveConsole(user, workspace), settings };
}
