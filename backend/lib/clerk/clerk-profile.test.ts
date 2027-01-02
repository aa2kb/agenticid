import type { User } from "@clerk/backend";
import { expect, it } from "vitest";

import { clerkProfile } from "./clerk-profile";

const account = {
  id: "user_ada",
  primaryEmailAddress: {
    emailAddress: " Ada@Example.test ",
    verification: { status: "verified" },
  },
  firstName: "Ada",
  lastName: null,
  banned: false,
  locked: true,
  updatedAt: 1000,
};
function profileOf(changes: object): unknown {
  const user: unknown = { ...account, ...changes };
  return clerkProfile(user as User);
}

it("keeps the directory's fields, with a clean address", () => {
  expect(profileOf({})).toEqual({
    clerkUserId: "user_ada",
    email: "ada@example.test",
    verified: true,
    firstName: "Ada",
    lastName: "",
    banned: false,
    locked: true,
    clerkUpdatedAt: new Date(1000),
  });
});

it("counts an address as verified only when Clerk says so", () => {
  const primaryEmailAddress = { emailAddress: "ada@example.test", verification: null };
  expect(profileOf({ primaryEmailAddress })).toMatchObject({ verified: false });
});

it.each([
  { primaryEmailAddress: null },
  { primaryEmailAddress: { emailAddress: "" } },
  { updatedAt: 0 },
  { banned: undefined },
  { locked: undefined },
])("refuses an account without %j", (changes) => {
  expect(() => profileOf(changes)).toThrow("Incomplete Clerk profile");
});
