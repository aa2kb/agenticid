import { ClerkAPIResponseError } from "@clerk/backend/errors";
import { expect, it, vi } from "vitest";

import { confirmMissing } from "./confirm-missing";

const known = ["user_ada", "user_bob"];
const listed: ReadonlySet<string> = new Set(["user_ada"]);
const missing = new ClerkAPIResponseError("missing", {
  status: 404,
  data: [{ code: "resource_not_found", message: "missing" }],
});

it("asks Clerk only for the ids the listing lacks", async () => {
  const request = vi.fn(async () => {
    throw missing;
  });
  await expect(confirmMissing("user", { known, listed }, request)).resolves.toEqual(["user_bob"]);
  expect(request).toHaveBeenCalledExactlyOnceWith("user_bob");
});

it.each(["user", "organization"] as const)(
  "stops when a %s the listing missed still exists",
  async (kind) => {
    await expect(confirmMissing(kind, { known, listed }, async (id) => ({ id }))).rejects.toThrow(
      `Missing ${kind} in snapshot`,
    );
  },
);
