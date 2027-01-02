import type { User } from "@schema";
import { beforeEach, expect, it, vi } from "vitest";

import type { SessionClaims } from "../session-claims";
import { openSession } from "./open-session";

const source = vi.hoisted(() => ({
  directoryReady: vi.fn<() => Promise<boolean>>(),
  membership: vi.fn<(userId: string, orgId: string) => Promise<string | null>>(),
  userForSession: vi.fn<(claims: SessionClaims) => Promise<User | null>>(),
}));
vi.mock("../directory/directory-ready", () => source);
vi.mock("../directory/membership", () => source);
vi.mock("../users", () => source);

const ISSUED = Date.parse("2026-05-01T10:00:00Z");
const user = { id: "us_1", email: "ada@example.com", invalidBefore: null } as User;
const claims: SessionClaims = {
  clerkUserId: "user_1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Byron",
  orgId: "org_1",
  orgRole: "org:member",
};
const open = async (
  changes: Partial<SessionClaims> = {},
  expectedOrg?: string,
): ReturnType<typeof openSession> =>
  openSession(
    { kind: "signed-in", claims: { ...claims, ...changes }, issued: ISSUED },
    expectedOrg,
  );

const refusal = (status: number, code: string, message: string): object => ({
  refused: { status, code, message },
});

beforeEach(() => {
  source.directoryReady.mockReset().mockResolvedValue(true);
  source.membership.mockReset().mockResolvedValue("org:admin");
  source.userForSession.mockReset().mockResolvedValue(user);
});

it("takes the role from the synchronized directory", async () => {
  expect(await open({}, "org_1")).toEqual({ user, orgId: "org_1", role: "org:admin" });
  expect(source.membership).toHaveBeenCalledWith("user_1", "org_1");
});

it("takes the role from the session token until the directory is ready", async () => {
  source.directoryReady.mockResolvedValue(false);
  expect(await open()).toEqual({ user, orgId: "org_1", role: "org:member" });
  expect(source.membership).not.toHaveBeenCalled();
});

it("needs no membership without a workspace", async () => {
  expect(await open({ orgId: null, orgRole: null })).toEqual({ user, orgId: null, role: null });
  expect(source.membership).not.toHaveBeenCalled();
});

it.each([null, ""])("refuses a person who is no member of the workspace (%j)", async (role) => {
  source.membership.mockResolvedValue(role);
  expect(await open()).toEqual(refusal(403, "forbidden", "Workspace membership required"));
});

it("refuses a session of another workspace than the console shows, before the user is read", async () => {
  expect(await open({}, "org_2")).toEqual(refusal(403, "forbidden", "Workspace changed"));
  expect(source.userForSession).not.toHaveBeenCalled();
});

it("refuses a deleted, banned or unknown user", async () => {
  source.userForSession.mockResolvedValue(null);
  expect(await open()).toEqual(refusal(401, "unauthorized", "Sign in required"));
});

it("refuses a session from before the user's sessions were ended", async () => {
  for (const [endedAt, isRefused] of [
    [ISSUED + 1, true],
    [ISSUED, true],
    [ISSUED - 1, false],
  ] as const) {
    source.userForSession.mockResolvedValue({ ...user, invalidBefore: new Date(endedAt) });
    expect("refused" in (await open())).toBe(isRefused);
  }
});
