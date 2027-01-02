import "./setup";
import { clerkDirectory, clerkMemberships, clerkOrganizations, users } from "@schema";
import { expect, it } from "vitest";
import { db } from "void/db";

import { memberClerkIds } from "@/server/clerk-orgs";
import { reconcile } from "@/server/clerk-reconcile";
import { dailyDirectory } from "@/server/clerk/daily-directory";
import { organizationIdsOf } from "@/server/clerk/organization-ids-of";
import { directoryReady } from "@/server/directory/directory-ready";
import { directoryWrite } from "@/server/directory/directory-write";
import { findUser } from "@/server/directory/find-user";
import { markSync } from "@/server/directory/mark-sync";
import { membership } from "@/server/directory/membership";

import { request } from "../../../support/app";
import { sessionToken, testEnv } from "../../../support/clerk";
import { clerkMissing } from "./clerk-missing";
import { clerkPerson } from "./clerk-person";
import { remote } from "./clerk-remote";
import { membershipEnds } from "./membership-ends";

type OrgEntry = { id: string; name: string; updatedAt: number };

/** Turns the directory sync on for one Clerk instance. */
function useInstance(instance: string): void {
  Object.assign(testEnv, {
    CLERK_INSTANCE_ID: instance,
    CLERK_WEBHOOK_SIGNING_SECRET: crypto.randomUUID(),
  });
}

/** One page of a Clerk list; `totalCount` may promise more than it holds. */
function pageOf(
  data: unknown[],
  totalCount = data.length,
): { data: unknown[]; totalCount: number } {
  return { data, totalCount };
}

/** A plain membership as Clerk's API returns it. */
function memberEntry(id: string, organization: OrgEntry, userId: string): unknown {
  return {
    id,
    organization,
    publicUserData: { userId },
    role: "org:member",
    updatedAt: organization.updatedAt,
  };
}

/** A membership the database still shows as open. */
function openMembership(
  id: string,
  clerkUserId: string,
  clerkUpdatedAt: Date,
): typeof clerkMemberships.$inferInsert {
  return {
    id,
    orgId: "org_closed",
    clerkUserId,
    role: "org:admin",
    clerkUpdatedAt,
    deletedAt: null,
  };
}

it("activates database permissions only after delivery and a full snapshot, and confirms absences", async () => {
  const instance = "ins_test";
  const orgId = "org_catchup";
  useInstance(instance);
  const first = clerkPerson("user_first", Date.now() - 1000);
  const pair = [first, clerkPerson("user_second", Date.now() - 1000)];
  const group = { id: orgId, name: "Test", updatedAt: Date.now() - 1000 };
  remote.getUserList.mockResolvedValue(pageOf(pair, 3));
  remote.getOrganizationList.mockResolvedValue(pageOf([group]));
  remote.getOrganizationMembershipList.mockResolvedValue(
    pageOf([memberEntry("orgmem_test", group, first.id)]),
  );
  await expect(reconcile(instance)).rejects.toThrow("Incomplete");
  expect(await db.select().from(users)).toHaveLength(0);
  remote.getUserList.mockResolvedValue(pageOf(pair));
  await dailyDirectory();
  await dailyDirectory();
  expect(remote.getUserList).toHaveBeenCalledTimes(2);
  expect(await directoryReady()).toBe(false);
  await directoryWrite((tx) => markSync(tx, instance, "receivedAt"));
  expect(await directoryReady()).toBe(true);
  remote.getOrganizationMembershipList.mockClear();
  const bearer = sessionToken({
    sub: "user_first",
    email: first.primaryEmailAddress.emailAddress,
    o: { id: orgId, rol: "admin" },
  });
  expect(await membership("user_first", orgId)).toBe("org:member");
  expect((await request("/api/me", { bearer })).status).toBe(200);
  expect(await memberClerkIds(orgId)).toEqual(["user_first"]);
  expect(await organizationIdsOf("user_first")).toEqual([orgId]);
  expect(remote.getOrganizationMembershipList).not.toHaveBeenCalled();
  expect(remote.getUser).not.toHaveBeenCalled();
  remote.getUserList.mockResolvedValue(pageOf([]));
  remote.getUser.mockRejectedValueOnce(new Error("timeout"));
  await expect(reconcile(instance)).rejects.toThrow("timeout");
  remote.getUser.mockRejectedValue(clerkMissing());
  await expect(reconcile(instance)).rejects.toThrow("Unusual");
  expect((await findUser("user_first"))!.deletedAt).toBeNull();
  remote.getUserList.mockResolvedValue(pageOf([first]));
  remote.getOrganizationMembershipList.mockResolvedValue(pageOf([]));
  await reconcile(instance);
  expect((await findUser("user_second"))!.deletedAt).toBeInstanceOf(Date);
  expect((await request("/api/me", { bearer })).status).toBe(403);
  expect(await db.select().from(clerkDirectory)).toHaveLength(1);
});

it("closes memberships left open by an organization that was already deleted", async () => {
  for (const table of [clerkMemberships, clerkOrganizations, users]) await db.delete(table);
  const instance = "ins_repair";
  const at = new Date(Date.now() - 5000);
  const closedAt = at.getTime();
  const early = new Date(at.getTime() - 5000);
  const person = clerkPerson("user_repair", early.getTime());
  const group = { id: "org_open", name: "Open", updatedAt: early.getTime() };
  remote.getUserList.mockResolvedValue(pageOf([person]));
  remote.getOrganizationList.mockResolvedValue(pageOf([group]));
  remote.getOrganizationMembershipList.mockResolvedValue(
    pageOf([memberEntry("orgmem_open", group, person.id)]),
  );
  await db
    .insert(clerkOrganizations)
    .values({ id: "org_closed", name: "Closed", clerkUpdatedAt: at, deletedAt: at });
  await db
    .insert(clerkMemberships)
    .values(["a", "b"].map((key) => openMembership(`orgmem_closed_${key}`, person.id, early)));
  await reconcile(instance);
  const repaired = await membershipEnds();
  expect(repaired).toMatchObject({
    orgmem_closed_a: closedAt,
    orgmem_closed_b: closedAt,
    orgmem_open: null,
  });
  expect((await findUser(person.id))!.deletedAt).toBeNull();
  await reconcile(instance);
  expect(await membershipEnds()).toEqual(repaired);
  // Between daily runs the minute task repairs a leftover without reading Clerk.
  useInstance(instance);
  await db.insert(clerkMemberships).values(openMembership("orgmem_closed_c", person.id, early));
  remote.getUserList.mockClear();
  await dailyDirectory();
  expect(remote.getUserList).not.toHaveBeenCalled();
  expect(await membershipEnds()).toEqual({ ...repaired, orgmem_closed_c: closedAt });
});
