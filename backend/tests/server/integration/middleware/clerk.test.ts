import { users } from "@schema";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";

import { db } from "@/server/database";

import { request } from "../../../support/app";
import { sessionToken, signIn } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

const DAY_MS = 86_400_000;

it("refuses a call for another workspace than the session's", async () => {
  const claims = {
    sub: "user_switch",
    email: "switch@example.com",
    o: { id: "org_a", rol: "admin" },
  };
  const bearer = sessionToken(claims);
  const response = await request("/api/me", { bearer, headers: { "x-console-org": "org_b" } });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    error: { code: "forbidden", message: "Workspace changed" },
  });
  const same = await request("/api/me", { bearer, headers: { "x-console-org": "org_a" } });
  expect(same.status).toBe(200);
});

it("refuses a session from before the user's sessions were ended", async () => {
  const { email, token } = signIn(`${uniqueName("ended")}@example.com`);
  expect((await request("/api/me", { bearer: token })).status).toBe(200);
  await db
    .update(users)
    .set({ invalidBefore: new Date(Date.now() + DAY_MS) })
    .where(eq(users.email, email));
  const response = await request("/api/me", { bearer: token });
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    error: { code: "unauthorized", message: "Sign in required" },
  });
});

it("draws the sidebar as the browser left it", async () => {
  const consoleData = async (cookie: string): Promise<unknown> =>
    (await request("/api/console/sign-in", { headers: { cookie } })).json();
  expect(await consoleData("sidebar_state=false")).toMatchObject({
    shared: { user: null, sidebarOpen: false },
  });
  expect(await consoleData("sidebar_state=true")).toMatchObject({ shared: { sidebarOpen: true } });
  expect(await consoleData("")).toMatchObject({ shared: { sidebarOpen: true } });
});
