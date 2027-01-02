import { expect, it, vi } from "vitest";

import { accountEnabled } from "./account-enabled";

const getUser = vi.hoisted(() => vi.fn());
vi.mock("./clerk-client", () => ({ clerkClient: () => ({ users: { getUser } }) }));

it.each([
  [{ id: "user_ada", banned: false }, true],
  [{ id: "user_ada", banned: true }, false],
  [{ id: "user_ada" }, false],
  [{ id: "user_bob", banned: false }, false],
])("reads %j as %s", async (user, isEnabled) => {
  getUser.mockResolvedValueOnce(user);
  await expect(accountEnabled("user_ada")).resolves.toBe(isEnabled);
});
