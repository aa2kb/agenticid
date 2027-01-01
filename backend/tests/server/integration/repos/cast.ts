import { agents, users, workspaces } from "@schema";
import { expect } from "vitest";
import { db, eq } from "void/db";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import type { GitServer } from "../../../support/git-test";
import { seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import type { Actor } from "./surface";

/** The identities and storage for one comparison run. */
export type Cast = {
  server: GitServer;
  world: World;
  owner: Actor;
  member: Actor;
  stranger: Actor;
};

/** A workspace with three agents and three signed-in people: an owner, a member to share with, and a stranger. */
export async function cast(
  server: GitServer,
  kind: "agent" | "user",
  orgMembers: Map<string, string[]>,
): Promise<Cast> {
  const world = await seedWorld();
  const org = `org_${world.suffix}`;
  await db.update(workspaces).set({ clerkOrgId: org }).where(eq(workspaces.id, world.workspaceId));
  const actors: Actor[] = [];
  for (const [agent, part] of [
    [world.ann, "owner"],
    [world.bob, "member"],
    [world.cy, "stranger"],
  ] as const) {
    if (kind === "agent") {
      await db.update(agents).set({ displayName: part }).where(eq(agents.id, agent.id));
      actors.push({ id: agent.id, type: "agent", key: agent.key, cookie: "" });
    } else {
      const email = `${part}.${world.suffix}@example.com`;
      const clerkUserId = `user_${part}_${world.suffix}`;
      const cookie = sessionToken(
        { sub: clerkUserId, email, first_name: part, o: { id: org } },
        600,
      );
      orgMembers.set(org, [...(orgMembers.get(org) ?? []), clerkUserId]);
      expect((await request("/api/repos", { cookie })).status).toBe(200);
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId));
      if (!user) throw new Error("Missing console user");
      actors.push({ id: user.id, type: "user", key: "", cookie });
    }
  }
  const [owner, member, stranger] = actors;
  if (!owner || !member || !stranger) throw new Error("Three repository actors required");
  return { server, world, owner, member, stranger };
}
