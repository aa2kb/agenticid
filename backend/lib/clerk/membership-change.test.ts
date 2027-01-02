import type { OrganizationMembershipJSON } from "@clerk/backend";
import { expect, it, vi } from "vitest";

import { membershipChange } from "./membership-change";

const putMember = vi.hoisted(() => vi.fn());
vi.mock("../directory/put-member", () => ({ putMember }));

const membership = {
  id: "orgmem_one",
  organization: { id: "org_one" },
  public_user_data: { user_id: "user_ada" },
  role: "org:member",
  updated_at: 1000,
};
const changeOf = (changes: object, deletedAt: Date | null = null): unknown =>
  membershipChange({ ...membership, ...changes } as OrganizationMembershipJSON, deletedAt);

it.each([{ public_user_data: { user_id: "" } }, { organization: { id: "" } }, { role: "" }])(
  "refuses a membership with %j",
  (changes) => {
    expect(() => changeOf(changes)).toThrow("Incomplete membership");
  },
);

it("needs the time of a change, and takes a deletion's from the event", () => {
  expect(() => changeOf({ updated_at: undefined })).toThrow("Missing event time");
  expect(() => changeOf({ updated_at: undefined }, new Date(2000))).not.toThrow();
  expect(putMember).not.toHaveBeenCalled();
});
