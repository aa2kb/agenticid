import type { Caller } from "@/server/teams/caller";

import { seedWorld } from "./teams-world";

/** The admin of a fresh workspace, signed in to the console. */
export async function seededAdmin(): Promise<Caller> {
  const { workspaceId, suffix } = await seedWorld();
  return {
    workspaceId,
    workspaceSlug: `${suffix}-co`,
    mailDomain: "mail.agenticid.cloud",
    agentId: null,
    admin: true,
    readAll: true,
    keyAdmin: true,
    actorType: "member",
    actorId: "us_admin",
  };
}
