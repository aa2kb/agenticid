import { ClerkAPIResponseError } from "@clerk/backend/errors";
import { expect, it } from "vitest";

import { findInClerk } from "./find-in-clerk";

const failure = (status: number, code: string): ClerkAPIResponseError =>
  new ClerkAPIResponseError("failed", { status, data: [{ code, message: "failed" }] });
const lookUpFailing = async (reason: Error): Promise<{ id: string } | null> =>
  findInClerk("user_ada", async () => {
    throw reason;
  });

it("answers the record", async () => {
  await expect(findInClerk("user_ada", async () => ({ id: "user_ada" }))).resolves.toEqual({
    id: "user_ada",
  });
});

it("answers null only when Clerk confirms that the record does not exist", async () => {
  await expect(lookUpFailing(failure(404, "resource_not_found"))).resolves.toBeNull();
});

it.each([failure(404, "host_invalid"), failure(500, "resource_not_found"), new Error("offline")])(
  "passes on any other failure (%s)",
  async (error) => {
    await expect(lookUpFailing(error)).rejects.toBe(error);
  },
);

it("refuses a record with another id", async () => {
  await expect(findInClerk("user_ada", async () => ({ id: "user_bob" }))).rejects.toThrow(
    "Mismatched Clerk identity",
  );
});
