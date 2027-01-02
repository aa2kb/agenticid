import { ClerkAPIResponseError } from "@clerk/backend/errors";
import { clerkDirectory, clerkMemberships, clerkOrganizations, users } from "@schema";
import { vi, it, expect } from "vitest";
import { db } from "void/db";

import { memberClerkIds, organizationIdsOf } from "@/server/clerk-orgs";
import { dailyDirectory, reconcile } from "@/server/clerk-reconcile";
import { directoryReady } from "@/server/directory/directory-ready";
import { directoryWrite } from "@/server/directory/directory-write";
import { findUser } from "@/server/directory/find-user";
import { markSync } from "@/server/directory/mark-sync";
import { membership } from "@/server/directory/membership";

import { request } from "../support/app";
import { testEnv, sessionToken } from "../support/clerk";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
const remote = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserList: vi.fn(),
  getOrganizationList: vi.fn(),
  getOrganizationMembershipList: vi.fn(),
}));
vi.mock("@clerk/backend", async (original) => {
  const real = (await import("../support/clerk-backend")).clerkBackendMock(await original());
  return {
    ...real,
    createClerkClient: (args: Parameters<typeof real.createClerkClient>[0]) => ({
      ...real.createClerkClient(args),
      users: remote,
      organizations: remote,
    }),
  };
});

it("activates database permissions only after delivery and a full snapshot, and confirms absences", async () => {
  const instance = "ins_test";
  const orgId = "org_catchup";
  Object.assign(testEnv, {
    CLERK_INSTANCE_ID: instance,
    CLERK_WEBHOOK_SIGNING_SECRET: crypto.randomUUID(),
  });
  const account = (id: string) => ({
    id,
    firstName: "Test",
    banned: false,
    locked: false,
    updatedAt: Date.now() - 1000,
    primaryEmailAddress: {
      emailAddress: `${id}@example.test`,
      verification: { status: "verified" },
    },
  });
  const first = account("user_first");
  const pair = [first, account("user_second")];
  const group = { id: orgId, name: "Test", updatedAt: Date.now() - 1000 };
  const entry = {
    id: "orgmem_test",
    organization: group,
    publicUserData: { userId: first.id },
    role: "org:member",
    updatedAt: group.updatedAt,
  };
  remote.getUserList.mockResolvedValue({ data: pair, totalCount: 3 });
  remote.getOrganizationList.mockResolvedValue({ data: [group], totalCount: 1 });
  remote.getOrganizationMembershipList.mockResolvedValue({ data: [entry], totalCount: 1 });
  await expect(reconcile(instance)).rejects.toThrow("Incomplete");
  expect(await db.select().from(users)).toHaveLength(0);
  remote.getUserList.mockResolvedValue({ data: pair, totalCount: 2 });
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
  remote.getUserList.mockResolvedValue({ data: [], totalCount: 0 });
  remote.getUser.mockRejectedValueOnce(new Error("timeout"));
  await expect(reconcile(instance)).rejects.toThrow("timeout");
  remote.getUser.mockRejectedValue(
    new ClerkAPIResponseError("missing", {
      status: 404,
      data: [{ code: "resource_not_found", message: "missing" }],
    }),
  );
  await expect(reconcile(instance)).rejects.toThrow("Unusual");
  expect((await findUser("user_first"))!.deletedAt).toBeNull();
  remote.getUserList.mockResolvedValue({ data: [pair[0]], totalCount: 1 });
  remote.getOrganizationMembershipList.mockResolvedValue({ data: [], totalCount: 0 });
  await reconcile(instance);
  expect((await findUser("user_second"))!.deletedAt).toBeTruthy();
  expect((await request("/api/me", { bearer })).status).toBe(403);
  expect(await db.select().from(clerkDirectory)).toHaveLength(1);
});

it("closes memberships left open by an organization that was already deleted", async () => {
  for (const table of [clerkMemberships, clerkOrganizations, users]) await db.delete(table);
  const instance = "ins_repair";
  const at = new Date(Date.now() - 5000);
  const early = new Date(+at - 5000);
  const person = {
    id: "user_repair",
    firstName: "Test",
    lastName: "",
    banned: false,
    locked: false,
    updatedAt: +early,
    primaryEmailAddress: {
      emailAddress: "repair@example.test",
      verification: { status: "verified" },
    },
  };
  const group = { id: "org_open", name: "Open", updatedAt: +early };
  remote.getUserList.mockResolvedValue({ data: [person], totalCount: 1 });
  remote.getOrganizationList.mockResolvedValue({ data: [group], totalCount: 1 });
  remote.getOrganizationMembershipList.mockResolvedValue({
    data: [
      {
        id: "orgmem_open",
        organization: group,
        publicUserData: { userId: person.id },
        role: "org:member",
        updatedAt: +early,
      },
    ],
    totalCount: 1,
  });
  await db
    .insert(clerkOrganizations)
    .values({ id: "org_closed", name: "Closed", clerkUpdatedAt: at, deletedAt: at });
  await db.insert(clerkMemberships).values(
    ["a", "b"].map((k) => ({
      id: `orgmem_closed_${k}`,
      orgId: "org_closed",
      clerkUserId: person.id,
      role: "org:admin",
      clerkUpdatedAt: early,
      deletedAt: null,
    })),
  );
  const state = async (): Promise<Record<string, number | null>> =>
    Object.fromEntries(
      (await db.select().from(clerkMemberships)).map((r) => [r.id, r.deletedAt && +r.deletedAt]),
    );
  await reconcile(instance);
  const repaired = await state();
  expect(repaired).toMatchObject({ orgmem_closed_a: +at, orgmem_closed_b: +at, orgmem_open: null });
  expect((await findUser(person.id))!.deletedAt).toBeNull();
  await reconcile(instance);
  expect(await state()).toEqual(repaired);
  // Between daily runs the minute task repairs a leftover without reading Clerk.
  Object.assign(testEnv, {
    CLERK_INSTANCE_ID: instance,
    CLERK_WEBHOOK_SIGNING_SECRET: crypto.randomUUID(),
  });
  await db.insert(clerkMemberships).values({
    id: "orgmem_closed_c",
    orgId: "org_closed",
    clerkUserId: person.id,
    role: "org:admin",
    clerkUpdatedAt: early,
    deletedAt: null,
  });
  remote.getUserList.mockClear();
  await dailyDirectory();
  expect(remote.getUserList).not.toHaveBeenCalled();
  expect(await state()).toEqual({ ...repaired, orgmem_closed_c: +at });
});
