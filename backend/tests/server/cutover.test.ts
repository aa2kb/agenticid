import { users } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import tick from "../../crons/search";
import { blocksWrite, readOnly } from "../../lib/cutover";
import { request } from "../support/app";
import { signIn, testEnv } from "../support/clerk";

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);
const work = vi.hoisted(() => vi.fn());
vi.mock("../../lib/mail/reconcile", () => ({ reconcileMail: work }));
vi.mock("../../lib/search/sync", () => ({ runSearchSync: work }));

it("pauses mutations, scheduled work and webhooks but preserves health, reads and Clerk sign-ins", async () => {
  expect(readOnly()).toBe(false);
  const previous = signIn("existing@example.com", "A", "B");
  expect((await request("/api/me", { cookie: previous.token })).status).toBe(200);
  const original = await db.select().from(users);
  const state = testEnv as typeof testEnv & { CUTOVER_READ_ONLY?: string };
  state.CUTOVER_READ_ONLY = "on";
  try {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) {
      for (const path of [
        "/api/webhooks/clerk",
        "/v1/tasks",
        "/api/workspaces",
        "/git/example/git-receive-pack",
      ]) {
        const res = await request(path, { method });
        expect(res.status).toBe(503);
        expect(res.headers.get("retry-after")).toBe("60");
      }
    }
    expect(blocksWrite("POST", "/git/example/git-upload-pack")).toBe(false);
    expect((await request("/api/health")).status).toBe(200);
    for (const user of [previous, signIn("another@example.com", "New", "User")]) {
      expect((await request("/api/me", { bearer: user.token })).status).toBe(200);
    }
    expect(await db.select().from(users)).toEqual(original);
    await (tick as unknown as () => Promise<void>)();
    expect(work).not.toHaveBeenCalled();
  } finally {
    delete state.CUTOVER_READ_ONLY;
  }
  expect(readOnly()).toBe(false);
});
