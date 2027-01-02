import type { UserJSON } from "@clerk/backend";
import { beforeEach, expect, it, vi } from "vitest";

import { userChange } from "./user-change";

const directory = vi.hoisted(() => ({ findUser: vi.fn(), putUser: vi.fn() }));
const currentProfile = vi.hoisted(() => vi.fn());
vi.mock("../directory/find-user", () => directory);
vi.mock("../directory/put-user", () => directory);
vi.mock("./current-profile", () => ({ currentProfile }));

const account = {
  id: "user_ada",
  primary_email_address_id: "main",
  email_addresses: [{ id: "main", email_address: "ada@example.test", verification: null }],
  banned: false,
  locked: false,
  updated_at: 1000,
};
const changeOf = async (changes: object): Promise<unknown> =>
  userChange({ ...account, ...changes } as unknown as UserJSON);

beforeEach(() => {
  vi.resetAllMocks();
});

it.each([
  { primary_email_address_id: "other" },
  { email_addresses: [{ id: "main", email_address: "" }] },
  { banned: undefined },
  { locked: undefined },
])("refuses the event of a known person with %j", async (changes) => {
  directory.findUser.mockResolvedValueOnce({ id: "us_ada" });
  await expect(changeOf(changes)).rejects.toThrow("Incomplete profile");
});

it("asks Clerk about a person we do not know yet, whatever the event says", async () => {
  currentProfile.mockResolvedValueOnce(null);
  await expect(changeOf({ banned: undefined })).resolves.toBe("absent");
  expect(currentProfile).toHaveBeenCalledExactlyOnceWith("user_ada");
  expect(directory.putUser).not.toHaveBeenCalled();
});
