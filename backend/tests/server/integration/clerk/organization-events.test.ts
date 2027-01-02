import "./setup";
import { clerkMemberships, clerkOrganizations, workspaces } from "@schema";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { clerkEvent } from "@/server/clerk-events";
import { findUser } from "@/server/directory/find-user";
import { membership } from "@/server/directory/membership";

import { clerkPerson } from "./clerk-person";
import { remote } from "./clerk-remote";
import { membershipEnds } from "./membership-ends";
import { personEvent } from "./person-event";
import { seedClerkWorkspace } from "./seed-clerk-workspace";
import { acceptSignedEvents, deliverEvent, signedEvent } from "./signed-event";

type Organization = { id: string; name: string; updated_at: number };
type MembershipEvent = {
  id: string;
  role: string;
  organization: Organization;
  public_user_data: { user_id: string };
  updated_at: number;
};

const start = Date.now() - 20_000;

beforeEach(acceptSignedEvents);
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** A plain member of an organization, as a Clerk webhook sends them. */
function memberOf(organization: Organization, id: string, userId: string): MembershipEvent {
  return {
    id,
    role: "org:member",
    organization,
    public_user_data: { user_id: userId },
    updated_at: start,
  };
}

/** Makes the next transaction fail when it changes memberships, after its earlier writes. */
function failNextMembershipWrite(): void {
  const run = db.transaction.bind(db);
  vi.spyOn(db, "transaction").mockImplementationOnce(((work: (tx: unknown) => Promise<unknown>) =>
    run(async (tx) => {
      const update = tx.update.bind(tx);
      vi.spyOn(tx, "update").mockImplementation(((table: never) => {
        if (table === clerkMemberships) throw new Error("failed");
        return update(table);
      }) as typeof tx.update);
      return work(tx);
    })) as typeof db.transaction);
}

it("follows org and role changes, handles removal out of order and suspends the workspace without deleting it", async () => {
  const id = "org_change";
  const org = { id, name: "Renamed", updated_at: start };
  const member = {
    id: "orgmem_one",
    role: "org:admin",
    organization: org,
    public_user_data: { user_id: "user_a" },
    updated_at: start,
  };
  await seedClerkWorkspace({ id: "ws_change", clerkOrgId: id, name: "Before", slug: "before" });
  await deliverEvent("organizationMembership.created", member);
  await deliverEvent("organization.created", org);
  expect(await membership("user_a", id)).toBe("org:admin");
  await deliverEvent("organizationMembership.updated", {
    ...member,
    updated_at: start + 110,
    role: "org:member",
  });
  await deliverEvent("organizationMembership.created", member);
  expect(await membership("user_a", id)).toBe("org:member");
  await deliverEvent("organizationMembership.deleted", member, start + 200);
  await deliverEvent("organizationMembership.updated", { ...member, updated_at: start + 300 });
  expect(await membership("user_a", id)).toBeNull();
  await deliverEvent("organization.deleted", { id });
  await deliverEvent("organization.updated", { ...org, updated_at: Date.now() + 300 });
  expect(
    (await db.select().from(workspaces).where(eq(workspaces.clerkOrgId, id)))[0],
  ).toMatchObject({ status: "suspended", name: "Renamed" });
  expect((await db.select().from(clerkOrganizations))[0]?.deletedAt).toBeInstanceOf(Date);
  expect((await db.select().from(clerkMemberships))[0]?.deletedAt).toBeInstanceOf(Date);
});

it("closes every membership with its organization and never reopens one from a late or repeated event", async () => {
  await db.delete(clerkMemberships);
  const gone = { id: "org_gone", name: "Gone", updated_at: start };
  const kept = { id: "org_kept", name: "Kept", updated_at: start };
  remote.getUser.mockResolvedValueOnce(clerkPerson("user_one", start));
  await deliverEvent("user.created", personEvent("user_one", start));
  for (const org of [gone, kept]) await deliverEvent("organization.created", org);
  for (const user of ["user_one", "user_two", "user_three"]) {
    await deliverEvent("organizationMembership.created", memberOf(gone, `orgmem_${user}`, user));
  }
  await deliverEvent("organizationMembership.created", memberOf(kept, "orgmem_kept", "user_one"));
  const before = await findUser("user_one");
  const closed = start + 500;
  await deliverEvent("organization.deleted", { id: gone.id }, closed);
  const expected = {
    orgmem_user_one: closed,
    orgmem_user_two: closed,
    orgmem_user_three: closed,
    orgmem_kept: null,
  };
  expect(await membershipEnds()).toEqual(expected);
  await deliverEvent("organization.deleted", { id: gone.id }, closed);
  await deliverEvent("organization.deleted", { id: gone.id }, closed + 100);
  await deliverEvent("organizationMembership.updated", {
    ...memberOf(gone, "orgmem_user_one", "user_one"),
    updated_at: closed + 200,
  });
  await deliverEvent("organizationMembership.created", {
    ...memberOf(gone, "orgmem_late", "user_four"),
    updated_at: closed + 200,
  });
  await deliverEvent(
    "organizationMembership.deleted",
    memberOf(gone, "orgmem_user_two", "user_two"),
    closed + 300,
  );
  expect(await membershipEnds()).toEqual({ ...expected, orgmem_late: closed });
  expect(await membership("user_four", gone.id)).toBeNull();
  expect(await membership("user_one", kept.id)).toBe("org:member");
  expect(await findUser("user_one")).toEqual(before);
});

it("keeps the organization open when closing its memberships fails", async () => {
  const org = { id: "org_atomic", name: "Atomic", updated_at: start };
  await deliverEvent("organization.created", org);
  await deliverEvent("organizationMembership.created", {
    id: "orgmem_atomic",
    role: "org:member",
    organization: org,
    public_user_data: { user_id: "user_one" },
    updated_at: start,
  });
  failNextMembershipWrite();
  expect((await clerkEvent(signedEvent("organization.deleted", { id: org.id }))).status).toBe(503);
  expect(
    (await db.select().from(clerkOrganizations).where(eq(clerkOrganizations.id, org.id)))[0]
      ?.deletedAt,
  ).toBeNull();
  await deliverEvent("organization.deleted", { id: org.id });
  expect(await membership("user_one", org.id)).toBeNull();
  expect(
    (await db.select().from(clerkMemberships).where(eq(clerkMemberships.orgId, org.id)))[0]
      ?.deletedAt,
  ).toBeInstanceOf(Date);
});
