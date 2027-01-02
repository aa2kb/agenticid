import type { ClerkClient } from "@clerk/backend";
import { expect, it, vi } from "vitest";

import { stageMemberships } from "./stage-memberships";

const MOMENT = 1000;
const remote = (id: string, changes: object = {}): object => ({
  id,
  organization: { id: "org_one" },
  publicUserData: { userId: `user_${id}` },
  role: "org:member",
  updatedAt: MOMENT,
  ...changes,
});
const local = (id: string): Awaited<ReturnType<typeof stageMemberships>>["active"][number] => ({
  id,
  orgId: "org_one",
  clerkUserId: `user_${id}`,
  role: "org:member",
  clerkUpdatedAt: new Date(MOMENT),
  deletedAt: null,
});
type Query = { userId?: string[] };

/** Clerk with these memberships in its listing, and these when asked for one person. */
function clerk(listed: object[], exact: object[] = []): ClerkClient {
  const getOrganizationMembershipList = vi.fn(async ({ userId }: Query) => {
    const data = userId === undefined ? listed : exact;
    return { data, totalCount: data.length };
  });
  return { organizations: { getOrganizationMembershipList } } as unknown as ClerkClient;
}

it("separates open memberships from the ones Clerk confirmed are gone", async () => {
  const roster = [local("one"), local("two"), { ...local("other"), orgId: "org_two" }];
  await expect(stageMemberships(clerk([remote("one")]), ["org_one"], roster)).resolves.toEqual({
    active: [local("one")],
    removed: [local("two")],
  });
});

it("stops when a membership the listing missed still exists", async () => {
  const api = clerk([remote("one")], [remote("two")]);
  await expect(stageMemberships(api, ["org_one"], [local("two")])).rejects.toThrow(
    "Missing member in snapshot",
  );
});

it.each([
  { organization: { id: "org_two" } },
  { publicUserData: null },
  { publicUserData: { userId: "" } },
  { updatedAt: 0 },
])("refuses a membership with %j", async (changes) => {
  const api = clerk([remote("one", changes)]);
  await expect(stageMemberships(api, ["org_one"], [])).rejects.toThrow("Incomplete membership");
});
