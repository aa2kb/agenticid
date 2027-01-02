import type { User } from "@schema";

import type { Console, HomeData } from "@/lib/console/types";

import { liveConsole } from "../console";
import { homeStats, NO_STATS } from "../home";
import { listAgents } from "../inbox/list-agents";
import { workspaceForOrg } from "../workspaces";
import { creationFor } from "./creation-for";
import { mailDeliveryOn } from "./mail-delivery-on";

/** Home: the workspace's numbers, and who may add the first agent. */
export async function homePage(
  user: User,
  orgId: string | null,
  orgRole: string | null,
): Promise<{ console: Console; home: HomeData }> {
  const workspace = await workspaceForOrg(orgId);
  const agents = workspace ? await listAgents(workspace.id) : [];
  const home: HomeData = {
    ...(workspace ? await homeStats(workspace.id) : NO_STATS),
    agentCount: agents.length,
    deliveryOn: mailDeliveryOn(),
    creation: creationFor(workspace, orgRole),
  };
  return { console: await liveConsole(user, workspace, agents), home };
}
