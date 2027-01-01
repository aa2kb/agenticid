/**
 * Git tokens: repository scoped, read or write, expiring. The secret is returned once by create and only its SHA-256 is
 * stored. A token never does more than its owner may do at the moment it is used (git.ts), and everyone sees and revokes
 * only their own.
 */
import { repoTokens, users } from "@schema";
import type { SQL } from "drizzle-orm";
import { and, desc, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { directoryWrite } from "@/server/directory";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { hashKey } from "../keys/secret";
import { atLeast, forbidden, openRepo } from "./access";
import type { Who } from "./access";
import { auditActor, eventInsert } from "./events";

export const GIT_TOKEN_PREFIX = "ia_git_";
export const TOKEN_TTL = { min: 60, max: 90 * 86_400, default: 86_400 };

export function newGitSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return (
    GIT_TOKEN_PREFIX +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "")
  );
}

export type GitToken = {
  id: string;
  scope: "read" | "write";
  prefix: string;
  status: "active" | "expired" | "revoked";
  createdAt: number;
  expiresAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

const present = (t: typeof repoTokens.$inferSelect): GitToken => ({
  id: t.id,
  scope: t.scope,
  prefix: t.prefix,
  status: t.revokedAt ? "revoked" : t.expiresAt.getTime() <= Date.now() ? "expired" : "active",
  createdAt: t.createdAt.getTime(),
  expiresAt: t.expiresAt.getTime(),
  lastUsedAt: t.lastUsedAt?.getTime() ?? null,
  revokedAt: t.revokedAt?.getTime() ?? null,
});

const own = (who: Who, repoId: string): SQL | undefined =>
  and(
    eq(repoTokens.workspaceId, who.workspaceId),
    eq(repoTokens.repoId, repoId),
    eq(repoTokens.ownerType, who.type),
    eq(repoTokens.ownerId, who.id),
  );

export async function listTokens(who: Who, repoId: string): Promise<GitToken[]> {
  const { repo } = await openRepo(who, repoId);
  const rows = await db
    .select()
    .from(repoTokens)
    .where(own(who, repo.id))
    .orderBy(desc(repoTokens.createdAt), desc(repoTokens.id));
  return rows.map(present);
}

export async function createToken(
  who: Who,
  repoId: string,
  input: { scope: "read" | "write"; expiresIn?: number | undefined },
): Promise<{ token: GitToken; secret: string }> {
  const { repo, role } = await openRepo(who, repoId);
  if (input.scope !== "read" && input.scope !== "write") {
    throw new ApiProblem(422, "invalid_scope", "scope must be read or write");
  }
  if (input.scope === "write" && !atLeast(role, "write")) {
    throw forbidden("A write token needs Write access. You have Read on this repository");
  }
  const ttl = input.expiresIn ?? TOKEN_TTL.default;
  if (!Number.isInteger(ttl) || ttl < TOKEN_TTL.min || ttl > TOKEN_TTL.max) {
    throw new ApiProblem(
      422,
      "invalid_expiry",
      `expiresIn is in seconds, from ${TOKEN_TTL.min} to ${TOKEN_TTL.max} (90 days)`,
    );
  }
  const secret = newGitSecret();
  const now = new Date();
  const id = newId("rt");
  const row = {
    id,
    workspaceId: who.workspaceId,
    repoId: repo.id,
    ownerType: who.type,
    ownerId: who.id,
    scope: input.scope,
    hash: await hashKey(secret),
    prefix: secret.slice(0, GIT_TOKEN_PREFIX.length + 6),
    expiresAt: new Date(now.getTime() + ttl * 1000),
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null,
  };
  const record = eventInsert(
    who,
    {
      repoId: repo.id,
      action: "repo.token_created",
      subjectType: who.type,
      subjectId: who.id,
      detail: input.scope,
    },
    now,
  );
  const audit = auditEntry(auditActor(who), "repo.token_created", "repo", repo.id, now);
  if (who.type === "user") {
    await directoryWrite(async (tx) => {
      const [owner] = await tx.select().from(users).where(eq(users.id, who.id));
      if (!owner || owner.deletedAt || owner.banned) throw forbidden("Account unavailable");
      await tx.insert(repoTokens).values(row);
      await tx.execute(record.getSQL());
      await tx.execute(audit.getSQL());
    });
  } else await atomic([db.insert(repoTokens).values(row), record, audit]);
  return { token: present(row), secret };
}

export async function revokeToken(
  who: Who,
  repoId: string,
  tokenId: string,
): Promise<{ id: string; revoked: true }> {
  const { repo } = await openRepo(who, repoId);
  const [token] = await db
    .select()
    .from(repoTokens)
    .where(and(own(who, repo.id), eq(repoTokens.id, tokenId)))
    .limit(1);
  if (!token) throw notFound();
  if (!token.revokedAt) {
    const now = new Date();
    await atomic([
      db
        .update(repoTokens)
        .set({ revokedAt: now })
        .where(and(eq(repoTokens.id, token.id), isNull(repoTokens.revokedAt))),
      eventInsert(
        who,
        {
          repoId: repo.id,
          action: "repo.token_revoked",
          subjectType: who.type,
          subjectId: who.id,
          detail: token.scope,
        },
        now,
      ),
      auditEntry(auditActor(who), "repo.token_revoked", "repo", repo.id, now),
    ]);
  }
  return { id: token.id, revoked: true };
}
