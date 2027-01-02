import { clerkMemberships } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { uniqueName } from "../../tests/support/unique-name";
import { directoryWrite } from "./directory-write";
import { membership } from "./membership";
import { putMember } from "./put-member";
import type { Member } from "./put-member";
import { putOrg } from "./put-org";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const START = new Date("2026-05-01T10:00:00Z");
const LATER = new Date("2026-05-01T11:00:00Z");

const saveMember = async (member: Member): Promise<void> =>
  directoryWrite((tx) => putMember(tx, member));

/** A member of a new organization, both saved. */
async function newMember(): Promise<Member> {
  const member = {
    id: uniqueName("orgmem_"),
    orgId: uniqueName("org_"),
    clerkUserId: uniqueName("user_"),
    role: "org:member",
    clerkUpdatedAt: START,
    deletedAt: null,
  };
  const org = { id: member.orgId, name: "Acme", clerkUpdatedAt: START, deletedAt: null };
  await directoryWrite((tx) => putOrg(tx, org));
  await saveMember(member);
  return member;
}

const saved = async ({ id }: Member): Promise<Member[]> =>
  db.select().from(clerkMemberships).where(eq(clerkMemberships.id, id));

it("refuses to move a membership to another person or organization", async () => {
  const member = await newMember();
  const next = { ...member, role: "org:admin", clerkUpdatedAt: LATER };
  const refused = "Invalid membership identity";
  await expect(saveMember({ ...next, clerkUserId: uniqueName("user_") })).rejects.toThrow(refused);
  await expect(saveMember({ ...next, orgId: uniqueName("org_") })).rejects.toThrow(refused);
  await expect(saved(member)).resolves.toEqual([member]);
});

it("ignores an older or repeated revision and never reopens a closed membership", async () => {
  const member = await newMember();
  const admin = { ...member, role: "org:admin", clerkUpdatedAt: LATER };
  await saveMember({ ...member, role: "org:admin" });
  await expect(saved(member)).resolves.toEqual([member]);
  await saveMember(admin);
  await saveMember({ ...member, deletedAt: START });
  await expect(membership(member.clerkUserId, member.orgId)).resolves.toBe("org:admin");
  await saveMember({ ...admin, deletedAt: LATER });
  await saveMember({ ...admin, clerkUpdatedAt: new Date(LATER.getTime() + 1) });
  await expect(membership(member.clerkUserId, member.orgId)).resolves.toBeNull();
});

it("gives nobody a role in an organization they are not in", async () => {
  const [member, other] = [await newMember(), await newMember()];
  await expect(membership(member.clerkUserId, other.orgId)).resolves.toBeNull();
  await expect(membership(uniqueName("user_"), member.orgId)).resolves.toBeNull();
});
