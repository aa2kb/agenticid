import { accessRequests } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import { HOURLY_CEILING, requestAccess } from "./access-requests";

vi.mock("void/db", async () => (await import("../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../tests/support/clerk")).voidEnvMock());

it("accepts the last place this hour and opens again after the limit expires", async () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const earlier = Array.from({ length: HOURLY_CEILING - 1 }, (_, index) => ({
    id: `ar_bulk${index}`,
    email: `bulk${index}@example.com`,
    createdAt: now,
    updatedAt: now,
  }));
  await db.insert(accessRequests).values(earlier);
  const last = await requestAccess({ email: "last@example.com" }, now);
  expect(last.status).toBe(201);
  const refused = await requestAccess({ email: "late@example.com" }, now);
  expect(refused).toMatchObject({ status: 429, body: { error: { code: "rate_limited" } } });
  const later = await requestAccess(
    { email: "late@example.com" },
    new Date(now.getTime() + 61 * 60 * 1000),
  );
  expect(later.status).toBe(201);
});
