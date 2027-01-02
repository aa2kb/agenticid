import { users } from "@schema";
import type { User } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import { uniqueName } from "../../tests/support/unique-name";
import { deleteUser } from "./delete-user";
import { directoryWrite } from "./directory-write";
import { findUser } from "./find-user";
import { putUser } from "./put-user";
import type { ClerkProfile, Profile } from "./put-user";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const START = new Date("2026-05-01T10:00:00Z");
const LATER = new Date("2026-05-01T11:00:00Z");

const saveUser = async (input: Profile | ClerkProfile): Promise<User | undefined> =>
  directoryWrite((tx) => putUser(tx, input));

/** A new person; the session's view and Clerk's own. */
function person(): { session: Profile; remote: ClerkProfile } {
  const clerkUserId = uniqueName("user_");
  const session = {
    clerkUserId,
    email: `${clerkUserId}@example.test`,
    firstName: "Ann",
    lastName: "Lee",
  };
  const state = { banned: false, locked: false, verified: true, clerkUpdatedAt: START };
  return { session, remote: { ...session, ...state } };
}

/** An account from before its owner had a Clerk id. */
async function unclaimedUser(email: string): Promise<string> {
  const id = uniqueName("us_");
  await db.insert(users).values({ id, email, createdAt: START, updatedAt: START });
  return id;
}

it("keeps a synchronized profile from a session and from an older or repeated revision", async () => {
  const { session, remote } = person();
  const saved = await saveUser(remote);
  await expect(saveUser({ ...session, firstName: "Old" })).resolves.toEqual(saved);
  await expect(saveUser({ ...remote, firstName: "Same" })).resolves.toEqual(saved);
  await expect(
    saveUser({ ...remote, firstName: "New", clerkUpdatedAt: LATER }),
  ).resolves.toMatchObject({
    id: saved?.id,
    firstName: "New",
  });
  await expect(saveUser({ ...remote, firstName: "Late" })).resolves.toMatchObject({
    firstName: "New",
  });
});

it("keeps a saved name that a session leaves out, and takes an empty one from Clerk", async () => {
  const { session, remote } = person();
  await saveUser(session);
  const names = { firstName: "", lastName: "May" };
  await expect(saveUser({ ...session, ...names })).resolves.toMatchObject({
    firstName: "Ann",
    lastName: "May",
  });
  await expect(saveUser({ ...remote, ...names })).resolves.toMatchObject(names);
});

it("links an unclaimed email to its verified owner only", async () => {
  const { remote } = person();
  const id = await unclaimedUser(remote.email);
  await expect(saveUser({ ...remote, verified: false })).rejects.toThrow(
    "Primary email still linked",
  );
  await expect(findUser(remote.clerkUserId)).resolves.toBeUndefined();
  await expect(saveUser(remote)).resolves.toMatchObject({ id, clerkUserId: remote.clerkUserId });
});

it("never hands over an email that belongs to somebody else", async () => {
  const owner = person();
  const other = person();
  const saved = await saveUser(owner.remote);
  const { email } = owner.remote;
  await expect(saveUser({ ...other.session, email })).resolves.toBeUndefined();
  await expect(saveUser({ ...other.remote, email })).rejects.toThrow("Primary email still linked");
  await saveUser(other.session);
  await expect(saveUser({ ...other.session, email, firstName: "Cy" })).resolves.toMatchObject({
    email: other.session.email,
    firstName: "Cy",
  });
  await expect(saveUser({ ...other.remote, email })).rejects.toThrow("Primary email still linked");
  await expect(findUser(owner.remote.clerkUserId)).resolves.toEqual(saved);
});

it("never revives a deleted user", async () => {
  const { session, remote } = person();
  await saveUser(remote);
  await directoryWrite((tx) => deleteUser(tx, remote.clerkUserId, LATER));
  const deleted = await findUser(remote.clerkUserId);
  expect(deleted?.deletedAt).toEqual(LATER);
  await expect(saveUser(session)).resolves.toEqual(deleted);
  const next = new Date(LATER.getTime() + 1);
  await expect(saveUser({ ...remote, clerkUpdatedAt: next })).resolves.toEqual(deleted);
});
