import "./setup";
import { users } from "@schema";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "void/db";

import { apiDocument } from "@/server/api/api-document";
import { clerkEvent } from "@/server/clerk-events";
import { findUser } from "@/server/directory/find-user";

import { testEnv } from "../../../support/clerk";
import { clerkMissing } from "./clerk-missing";
import { clerkPerson } from "./clerk-person";
import { remote } from "./clerk-remote";
import { personEvent } from "./person-event";
import { acceptSignedEvents, signedEvent, WEBHOOK_URL } from "./signed-event";

const start = Date.now() - 20_000;

beforeEach(acceptSignedEvents);
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("rejects unsigned, changed, stale, large, foreign and plaintext requests before work", async () => {
  expect(apiDocument().paths?.["/api/webhooks/clerk"]?.post).toMatchObject({
    security: [],
    "x-cli": false,
  });
  for (const req of [
    new Request(WEBHOOK_URL, { method: "POST" }),
    ...[
      { age: 303 },
      { age: -310 },
      { tamper: true },
      { instance: "ins_other" },
      { url: WEBHOOK_URL.replace("https", "http") },
    ].map((c) => signedEvent("user.created", personEvent("user_fake", start), c)),
    signedEvent("user.created", { id: "a".repeat(262_145) }),
  ]) {
    expect((await clerkEvent(req)).status).toBe(400);
  }
  Object.assign(testEnv, { CLERK_WEBHOOK_SIGNING_SECRET: "" });
  expect(
    (await clerkEvent(signedEvent("user.created", personEvent("user_fake", start)))).status,
  ).toBe(503);
  expect(remote.getUser).not.toHaveBeenCalled();
  expect(await db.select().from(users)).toHaveLength(0);
});

it("ignores only confirmed missing people and retries database and network failures", async () => {
  remote.getUser.mockRejectedValueOnce(clerkMissing()).mockRejectedValueOnce(new Error("offline"));
  const receipt = await clerkEvent(signedEvent("user.created", { id: "user_absent" }));
  expect(receipt.status).toBe(200);
  expect(receipt.headers.get("X-Directory-Result")).toBe("absent");
  expect(await findUser("user_absent")).toBeUndefined();
  expect(
    (await clerkEvent(signedEvent("user.created", personEvent("user_absent", start)))).status,
  ).toBe(503);
  remote.getUser.mockResolvedValueOnce(clerkPerson("user_unavailable", start));
  vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("failed"));
  expect(
    (await clerkEvent(signedEvent("user.updated", personEvent("user_unavailable", start + 500))))
      .status,
  ).toBe(503);
});
