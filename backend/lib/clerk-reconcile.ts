import {
  clerkDirectory,
  clerkMemberships as members,
  clerkOrganizations as orgs,
  users,
  workspaces,
} from "@schema";
import { and, eq, isNotNull, isNull } from "void/db";
import { env } from "void/env";

import { lookup, profile, source } from "./clerk-source";
import { db } from "./database";
import {
  closeMemberships,
  deleteUser,
  directoryWrite,
  markSync,
  putMember,
  putOrg,
  putUser,
} from "./directory";
import type { Member } from "./directory";

type Page<T> = { data: T[]; totalCount: number };
async function complete<T extends { id: string }>(page: (offset: number) => Promise<Page<T>>) {
  const found = new Map<string, T>();
  let expected: number | undefined;
  do {
    const { data, totalCount } = await page(found.size);
    expected ??= totalCount;
    if (
      !Number.isSafeInteger(totalCount) ||
      expected !== totalCount ||
      data.length !== Math.min(100, totalCount - found.size)
    ) {
      throw new Error("Incomplete directory");
    }
    for (const row of data) {
      if (!row.id || found.has(row.id)) throw new Error("Duplicate directory page");
      found.set(row.id, row);
    }
  } while (found.size < expected);
  return found;
}

function checkRemoval(removed: number, total: number) {
  if (removed > 3 || (removed > 1 && removed * 4 > total)) {
    console.warn("Clerk reconciliation stopped for review", { removed, total });
    throw new Error("Unusual deletion count");
  }
}

// Stage the full snapshot and confirm absences before committing anything. Concurrent events win by revision.
export async function reconcile(instanceId: string, api = source()) {
  const started = new Date();
  const [known, linked, stored, roster, people, groups] = await Promise.all([
    db
      .select({ id: users.clerkUserId })
      .from(users)
      .where(and(isNotNull(users.clerkUserId), isNull(users.deletedAt))),
    db
      .select({ id: workspaces.clerkOrgId })
      .from(workspaces)
      .where(and(isNotNull(workspaces.clerkOrgId), eq(workspaces.status, "active"))),
    db.select({ id: orgs.id }).from(orgs).where(isNull(orgs.deletedAt)),
    db.select().from(members).where(isNull(members.deletedAt)),
    complete((offset) => api.users.getUserList({ limit: 100, offset })),
    complete((offset) => api.organizations.getOrganizationList({ limit: 100, offset })),
  ]);
  const gone: string[] = [];
  const closed: string[] = [];
  const removed: Member[] = [];
  const active: Member[] = [];
  for (const { id } of known) {
    if (id && !people.has(id)) {
      if (await lookup(id, () => api.users.getUser(id)))
        throw new Error("Missing user in snapshot");
      gone.push(id);
    }
  }
  const ids = new Set([...linked, ...stored].map((o) => o.id));
  for (const id of ids) {
    if (id && !groups.has(id)) {
      if (await lookup(id, () => api.organizations.getOrganization({ organizationId: id }))) {
        throw Error("Missing organization in snapshot");
      }
      closed.push(id);
    }
  }
  checkRemoval(gone.length, known.length);
  checkRemoval(closed.length, ids.size);
  for (const orgId of groups.keys()) {
    const list = (offset: number, userId?: string[]) =>
      api.organizations.getOrganizationMembershipList({
        organizationId: orgId,
        limit: 100,
        offset,
        ...(userId ? { userId } : {}),
      });
    const page = await complete(list);
    for (const m of page.values()) {
      if (m.organization.id !== orgId || !m.publicUserData?.userId || !m.updatedAt) {
        throw new Error("Incomplete membership");
      }
      active.push({
        id: m.id,
        orgId,
        clerkUserId: m.publicUserData.userId,
        role: m.role,
        clerkUpdatedAt: new Date(m.updatedAt),
        deletedAt: null,
      });
    }
    for (const row of roster) {
      if (row.orgId === orgId && !page.has(row.id)) {
        // Clerk exposes memberships as a collection. Confirm the exact user and organization a second time.
        const exact = await complete((offset) => list(offset, [row.clerkUserId]));
        if (exact.has(row.id)) throw new Error("Missing member in snapshot");
        removed.push(row);
      }
    }
  }
  checkRemoval(removed.length, roster.length);
  const profiles = [...people.values()].map(profile);
  const orphaned = await directoryWrite(async (tx) => {
    for (const id of gone) await deleteUser(tx, id, started);
    for (const id of closed) {
      await putOrg(tx, { id, name: "", clerkUpdatedAt: started, deletedAt: started });
    }
    for (const row of removed) {
      await putMember(tx, { ...row, clerkUpdatedAt: started, deletedAt: started });
    }
    for (const person of profiles) await putUser(tx, person);
    for (const org of groups.values()) {
      await putOrg(tx, {
        id: org.id,
        name: org.name,
        clerkUpdatedAt: new Date(org.updatedAt),
        deletedAt: null,
      });
    }
    for (const row of active) await putMember(tx, row);
    // Repairs memberships left open by an organization deletion that was processed earlier.
    const count = await closeMemberships(tx);
    await markSync(tx, instanceId, "reconciledAt");
    return count;
  });
  console.info("Clerk reconciliation complete", {
    users: people.size,
    organizations: groups.size,
    memberships: active.length,
    removed: gone.length + closed.length + removed.length,
    orphaned,
  });
}

export async function dailyDirectory() {
  const id = env.CLERK_INSTANCE_ID;
  if (!id || !env.CLERK_WEBHOOK_SIGNING_SECRET) return;
  const [state] = await db.select().from(clerkDirectory).where(eq(clerkDirectory.instanceId, id));
  if (!state?.reconciledAt || Date.now() - state.reconciledAt.getTime() >= 86_400_000) {
    return reconcile(id);
  }
  // Between full runs, repair local leftovers without calling Clerk.
  await directoryWrite((tx) => closeMemberships(tx));
}
