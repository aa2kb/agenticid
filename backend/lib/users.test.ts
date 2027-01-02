import type { User } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionClaims } from "./session-claims";
import { userForSession } from "./users";

const mocks = vi.hoisted(() => ({
  env: { CLERK_INSTANCE_ID: undefined as string | undefined },
  currentProfile: vi.fn(),
  findUser: vi.fn(),
  putUser: vi.fn(),
  readOnly: vi.fn(),
}));
vi.mock("void/env", () => ({ env: mocks.env }));
vi.mock("./clerk/current-profile", () => ({ currentProfile: mocks.currentProfile }));
vi.mock("./cutover", () => ({ readOnly: mocks.readOnly }));
vi.mock("./directory/find-user", () => ({ findUser: mocks.findUser }));
vi.mock("./directory/put-user", () => ({ putUser: mocks.putUser }));
vi.mock("./directory/directory-write", () => ({
  directoryWrite: async (write: (tx: unknown) => unknown) => write("tx"),
}));

const CLAIMS: SessionClaims = {
  clerkUserId: "user_1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  orgId: null,
  orgRole: null,
};
const STORED: User = {
  id: "us_1",
  clerkUserId: "user_1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  banned: false,
  locked: false,
  clerkUpdatedAt: null,
  deletedAt: null,
  invalidBefore: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.env.CLERK_INSTANCE_ID = undefined;
  mocks.readOnly.mockReturnValue(false);
  mocks.findUser.mockResolvedValue(STORED);
  mocks.putUser.mockResolvedValue(STORED);
});

describe("a person with a row", () => {
  it.each([{ deletedAt: new Date(1) }, { banned: true }])("is refused when %o", async (change) => {
    mocks.findUser.mockResolvedValue({ ...STORED, ...change });
    expect(await userForSession(CLAIMS)).toBeNull();
    expect(mocks.putUser).not.toHaveBeenCalled();
  });

  it("is refused when the write finds the account removed or banned", async () => {
    const claims = { ...CLAIMS, firstName: "Augusta" };
    mocks.putUser.mockResolvedValueOnce({ ...STORED, deletedAt: new Date(1) });
    expect(await userForSession(claims)).toBeNull();
    mocks.putUser.mockResolvedValueOnce({ ...STORED, banned: true });
    expect(await userForSession(claims)).toBeNull();
  });

  it("is written only when the session says something new", async () => {
    expect(await userForSession({ ...CLAIMS, firstName: "", lastName: "" })).toBe(STORED);
    expect(mocks.putUser).not.toHaveBeenCalled();
    for (const change of [{ email: "a@b.co" }, { firstName: "Augusta" }, { lastName: "King" }]) {
      await userForSession({ ...CLAIMS, ...change });
      expect(mocks.putUser).toHaveBeenLastCalledWith("tx", { ...CLAIMS, ...change });
    }
    expect(mocks.currentProfile).not.toHaveBeenCalled();
  });

  it("is never changed by a session once Clerk's events keep the row, or while writes are off", async () => {
    const renamed = { ...CLAIMS, firstName: "Augusta" };
    const synced = { ...STORED, clerkUpdatedAt: new Date(1) };
    mocks.findUser.mockResolvedValueOnce(synced);
    expect(await userForSession(renamed)).toBe(synced);
    mocks.readOnly.mockReturnValue(true);
    expect(await userForSession(renamed)).toBe(STORED);
    expect(mocks.putUser).not.toHaveBeenCalled();
  });
});

describe("a person without a row", () => {
  beforeEach(() => {
    mocks.findUser.mockReset();
  });

  it("is stored from Clerk's own profile, and refused when Clerk no longer has them", async () => {
    mocks.env.CLERK_INSTANCE_ID = "ins_1";
    mocks.currentProfile.mockResolvedValueOnce({ clerkUserId: "user_1" });
    expect(await userForSession(CLAIMS)).toBe(STORED);
    expect(mocks.putUser).toHaveBeenLastCalledWith("tx", { clerkUserId: "user_1" });
    mocks.currentProfile.mockResolvedValueOnce(null);
    expect(await userForSession(CLAIMS)).toBeNull();
    expect(mocks.putUser).toHaveBeenCalledTimes(1);
  });

  it("is refused while writes are off where Clerk's directory is kept, and known for one request elsewhere", async () => {
    mocks.readOnly.mockReturnValue(true);
    expect(await userForSession(CLAIMS)).toMatchObject({
      id: "pending_user_1",
      email: "ada@example.com",
      banned: false,
      deletedAt: null,
    });
    mocks.env.CLERK_INSTANCE_ID = "ins_1";
    expect(await userForSession(CLAIMS)).toBeNull();
    expect(mocks.putUser).not.toHaveBeenCalled();
  });
});
