import { repos, repoTokens } from "@schema";
import { and, eq, isNull } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import { hashKey } from "../keys/hash-key";
import { atLeast } from "./at-least";
import { disableToken } from "./disable-token";
import type { GitCall } from "./git-call";
import { gitRefusal } from "./git-refusal";
import { gitSecret } from "./git-secret";
import type { Role, TokenRow, Who } from "./model";
import { ownerStanding } from "./owner-standing";
import { rolesFor } from "./roles-for";

/** "Last used" is written at most this often. */
const USE_RESOLUTION_MS = 60_000;

async function usableToken(secret: string): Promise<TokenRow | null> {
  if (!gitSecret.looksRight(secret)) return null;
  const [token] = await db
    .select()
    .from(repoTokens)
    .where(eq(repoTokens.hash, await hashKey(secret)))
    .limit(1);
  return token && !token.revokedAt && token.expiresAt.getTime() > Date.now() ? token : null;
}

async function roleIn(who: Who, repoId: string): Promise<Role | undefined> {
  const [repo] = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, repoId)))
    .limit(1);
  if (!repo) return undefined;
  const roles = await rolesFor(who, [repo]);
  return roles.get(repo.id);
}

/** A ban or identity relink can revoke a person's token while the checks with Clerk are in flight. */
async function isRevokedMeanwhile(token: TokenRow): Promise<boolean> {
  if (token.ownerType !== "user") return false;
  const active = await db
    .select({ id: repoTokens.id })
    .from(repoTokens)
    .where(and(eq(repoTokens.id, token.id), isNull(repoTokens.revokedAt)))
    .limit(1);
  return active.length === 0;
}

/** Whether the token's owner may still use it. One that no longer fits is turned off. */
async function refuseOwner(token: TokenRow): Promise<Response | null> {
  const who: Who = { workspaceId: token.workspaceId, type: token.ownerType, id: token.ownerId };
  const standing = await ownerStanding(who);
  if (standing !== "active") {
    await disableToken(who, token, standing === "account" ? "account" : "token");
    return gitRefusal.unauthorized();
  }
  const role = await roleIn(who, token.repoId);
  if (!role || (token.scope === "write" && !atLeast(role, "write"))) {
    await disableToken(who, token, "token");
    return role ? gitRefusal.unauthorized() : gitRefusal.notFound();
  }
  return (await isRevokedMeanwhile(token)) ? gitRefusal.unauthorized() : null;
}

async function recordUse(token: TokenRow): Promise<void> {
  const last = token.lastUsedAt?.getTime() ?? 0;
  if (readOnly() || Date.now() - last <= USE_RESOLUTION_MS) return;
  await db.update(repoTokens).set({ lastUsedAt: new Date() }).where(eq(repoTokens.id, token.id));
}

/** The live check of one Git request: a response to refuse with, or null to let it through. */
export async function authorizeGit(call: GitCall): Promise<Response | null> {
  const token = await usableToken(call.secret);
  if (!token) return gitRefusal.unauthorized();
  if (token.repoId !== call.repoId) return gitRefusal.notFound();
  const refused = await refuseOwner(token);
  if (refused) return refused;
  if (call.service === "git-receive-pack" && token.scope !== "write") {
    return gitRefusal.because({
      status: 403,
      message: "this token is read only. Pushing needs a write token and Write access",
    });
  }
  await recordUse(token);
  return null;
}
