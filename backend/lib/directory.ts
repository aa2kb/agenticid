import {
  clerkDirectory,
  clerkMemberships as members,
  clerkOrganizations as orgs,
  repoTokens,
  users,
  workspaces,
} from "@schema";
import type { User } from "@schema";
import { and, desc, eq, isNotNull, isNull, sql } from "void/db";
import { env } from "void/env";

import { db } from "./database";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Profile = Pick<User, "firstName" | "lastName" | "email"> & { clerkUserId: string };
export type ClerkProfile = Profile & {
  banned: boolean;
  locked: boolean;
  clerkUpdatedAt: Date;
  verified: boolean;
};
export type Org = typeof orgs.$inferSelect;
export type Member = typeof members.$inferSelect;

// Serialize identity mutations, including an email moving between two IDs. Never wait on Clerk inside the lock.
export async function directoryWrite<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('agenticid-clerk-directory'))`);
    return fn(tx);
  });
}

export const findUser = async (id: string) =>
  (await db.select().from(users).where(eq(users.clerkUserId, id)).limit(1))[0] as User | undefined;

async function revoke(tx: Tx, at: Date, userId?: string, workspaceId?: string): Promise<void> {
  await tx
    .update(repoTokens)
    .set({ revokedAt: at })
    .where(
      and(
        eq(repoTokens.ownerType, "user"),
        isNull(repoTokens.revokedAt),
        userId ? eq(repoTokens.ownerId, userId) : undefined,
        workspaceId ? eq(repoTokens.workspaceId, workspaceId) : undefined,
      ),
    );
}

/** Session claims have no authoritative update time. Never roll a synchronized profile back from a JWT. */
export async function putUser(tx: Tx, input: Profile | ClerkProfile): Promise<User | undefined> {
  const [current] = await tx.select().from(users).where(eq(users.clerkUserId, input.clerkUserId));
  const remote = "clerkUpdatedAt" in input ? input : null;
  if (
    current?.deletedAt ||
    (current?.clerkUpdatedAt && (!remote || current.clerkUpdatedAt >= remote.clerkUpdatedAt))
  ) {
    return current;
  }
  const [holder] = await tx
    .select()
    .from(users)
    .where(and(eq(users.email, input.email), isNull(users.deletedAt)));
  const link = !current && holder && !holder.clerkUserId && (!remote || remote.verified);
  const row = current ?? (link ? holder : undefined);
  if (holder && holder.id !== row?.id && !current && !remote) return undefined;
  if (remote && holder && holder.id !== row?.id) throw new Error("Primary email still linked");
  const now = new Date();
  const fields = {
    clerkUserId: input.clerkUserId,
    email: !remote && current && holder && current.id !== holder.id ? current.email : input.email,
    firstName: remote ? remote.firstName : input.firstName || row?.firstName || "",
    lastName: remote ? remote.lastName : input.lastName || row?.lastName || "",
    updatedAt: now,
    ...(remote && {
      banned: remote.banned,
      locked: remote.locked,
      clerkUpdatedAt: remote.clerkUpdatedAt,
    }),
    ...(remote?.banned && { invalidBefore: remote.clerkUpdatedAt }),
  };
  // A conflicting linked email is retried by Clerk after the previous identity's deletion, never transferred.
  const [saved] = row
    ? await tx.update(users).set(fields).where(eq(users.id, row.id)).returning()
    : await tx
        .insert(users)
        .values({
          ...fields,
          id: `us_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`,
          createdAt: now,
        })
        .returning();
  if (!saved) throw new Error("The user was not saved");
  if (saved.banned) await revoke(tx, now, saved.id);
  return saved;
}

export async function deleteUser(tx: Tx, id: string, at: Date): Promise<void> {
  const [row] = await tx.select().from(users).where(eq(users.clerkUserId, id));
  if (!row || row.deletedAt || (row.clerkUpdatedAt && row.clerkUpdatedAt > at)) return;
  await tx
    .update(users)
    .set({ deletedAt: at, clerkUpdatedAt: at, updatedAt: new Date() })
    .where(eq(users.id, row.id));
  await revoke(tx, at, row.id);
}

/** Clerk may send no event per member when an organization is deleted. Closes every open membership of deleted organizations. */
export async function closeMemberships(tx: Tx, orgId?: string): Promise<number> {
  const closed = await tx
    .update(members)
    .set({
      deletedAt: orgs.deletedAt,
      clerkUpdatedAt: sql`greatest(${members.clerkUpdatedAt}, ${orgs.deletedAt})`,
    })
    .from(orgs)
    .where(
      and(
        eq(members.orgId, orgs.id),
        isNotNull(orgs.deletedAt),
        isNull(members.deletedAt),
        orgId ? eq(orgs.id, orgId) : undefined,
      ),
    )
    .returning({ id: members.id });
  return closed.length;
}

export async function putOrg(tx: Tx, next: Org): Promise<void> {
  await saveOrg(tx, next);
  if (next.deletedAt) await closeMemberships(tx, next.id);
}

async function saveOrg(tx: Tx, next: Org): Promise<void> {
  const [old] = await tx.select().from(orgs).where(eq(orgs.id, next.id));
  if (
    old &&
    (old.deletedAt ||
      old.clerkUpdatedAt > next.clerkUpdatedAt ||
      (!next.deletedAt && +old.clerkUpdatedAt === +next.clerkUpdatedAt))
  ) {
    return;
  }
  const row = next.deletedAt && old ? { ...next, name: old.name } : next;
  await tx.insert(orgs).values(row).onConflictDoUpdate({ target: orgs.id, set: row });
  const [workspace] = await tx
    .update(workspaces)
    .set(next.deletedAt ? { status: "suspended" } : { name: next.name })
    .where(eq(workspaces.clerkOrgId, next.id))
    .returning({ id: workspaces.id });
  if (workspace && next.deletedAt) await revoke(tx, next.deletedAt, undefined, workspace.id);
}

export async function putMember(tx: Tx, next: Member): Promise<void> {
  const [old] = await tx.select().from(members).where(eq(members.id, next.id));
  if (
    old &&
    (old.deletedAt ||
      old.clerkUpdatedAt > next.clerkUpdatedAt ||
      (!next.deletedAt && +old.clerkUpdatedAt === +next.clerkUpdatedAt))
  ) {
    return;
  }
  if (old && (old.clerkUserId !== next.clerkUserId || old.orgId !== next.orgId)) {
    throw new Error("Invalid membership identity");
  }
  await tx.insert(members).values(next).onConflictDoUpdate({ target: members.id, set: next });
  // A late event must not open a membership of a deleted organization.
  if (!next.deletedAt) {
    await closeMemberships(tx, next.orgId);
    return;
  }
  const [workspace] = await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, next.orgId));
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, next.clerkUserId));
  if (workspace && user) await revoke(tx, next.deletedAt, user.id, workspace.id);
}

export async function markSync(tx: Tx, instanceId: string, field: "receivedAt" | "reconciledAt") {
  const change = { [field]: new Date() };
  await tx
    .insert(clerkDirectory)
    .values({ instanceId, ...change })
    .onConflictDoUpdate({ target: clerkDirectory.instanceId, set: change });
}

// Keep the previous membership source until BOTH a verified delivery and a complete snapshot have committed.
export async function directoryReady(): Promise<boolean> {
  if (!env.CLERK_INSTANCE_ID) return false;
  const [row] = await db
    .select()
    .from(clerkDirectory)
    .where(eq(clerkDirectory.instanceId, env.CLERK_INSTANCE_ID));
  return Boolean(row?.receivedAt && row.reconciledAt);
}

export const liveMember = and(isNull(members.deletedAt), isNull(orgs.deletedAt));
export async function membership(userId: string, orgId: string): Promise<string | null> {
  const [row] = await db
    .select({ role: members.role })
    .from(members)
    .innerJoin(orgs, eq(members.orgId, orgs.id))
    .where(and(liveMember, eq(members.clerkUserId, userId), eq(members.orgId, orgId)))
    .orderBy(desc(members.clerkUpdatedAt))
    .limit(1);
  return row?.role ?? null;
}
