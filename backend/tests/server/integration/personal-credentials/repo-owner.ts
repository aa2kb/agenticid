import { repos, workspaces } from "@schema";
import { vi } from "vitest";
import type { Mock } from "vitest";
import { db, eq } from "void/db";

import { createToken } from "@/server/repos/create-token";
import { gitResponse } from "@/server/repos/git";
import type { GitToken } from "@/server/repos/shown-token";
import { userForSession } from "@/server/users";

import { seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { identity } from "./clerk-identity";

type Claims = Parameters<typeof userForSession>[0];
type Issued = { token: GitToken; secret: string };
type RepoOwner = {
  /** Clones the repository with a token (the first one unless named) and returns the status. */
  clone: (secret?: string) => Promise<number>;
  mint: () => Promise<Issued>;
  userId: string;
  claims: Claims;
  id: string;
  token: Issued;
  world: World;
  upstream: Mock<() => Promise<Response>>;
};

/** Stores the repository "demo" that a person owns. */
async function seedRepo(id: string, workspaceId: string, ownerId: string): Promise<void> {
  const now = new Date();
  await db.insert(repos).values({
    id,
    name: "demo",
    nameKey: "demo",
    workspaceId,
    ownerType: "user",
    ownerId,
    createdAt: now,
    updatedAt: now,
  });
}

/** Reads a repository over Git with one secret and returns the status. */
async function cloneStatus(id: string, secret: string): Promise<number> {
  const response = await gitResponse(
    new Request(`https://example.test/git/${id}/demo.git/info/refs?service=git-upload-pack`, {
      headers: { authorization: `Bearer ${secret}` },
    }),
  );
  return response.status;
}

/** A person in a workspace with a repository of their own and a token that reads it. */
export async function repoOwner(prepared?: World): Promise<RepoOwner> {
  const world = prepared ?? (await seedWorld());
  const { workspaceId } = world;
  const id = workspaceId.replace("ws_", "rp_");
  const orgId = `org_${id}`;
  const clerkUserId = `user_${id}`;
  const email = `${id}@example.test`;
  const claims = { email, orgId, clerkUserId, firstName: "", lastName: "", orgRole: "org:member" };
  const { id: userId } = (await userForSession(claims))!;
  await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, workspaceId));
  await seedRepo(id, workspaceId, userId);
  const mint = (): Promise<Issued> =>
    createToken({ type: "user", id: userId, workspaceId }, id, { scope: "read" });
  const token = await mint();
  identity.account.mockResolvedValue({ id: clerkUserId, banned: false });
  identity.memberships.mockResolvedValue({ data: [{ organization: { id: orgId } }] });
  const upstream = vi.fn(async () => new Response("fixture"));
  vi.stubGlobal("fetch", upstream);
  const clone = (secret = token.secret): Promise<number> => cloneStatus(id, secret);
  return { clone, mint, userId, claims, id, token, world, upstream };
}
