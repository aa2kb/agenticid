import { afterEach, expect, it, vi } from "vitest";

import { request } from "../../support/app";
import { signIn } from "../../support/clerk";

vi.mock("void/db", async () => (await import("../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../support/clerk-backend")).clerkBackendMock(await original()),
);

/** Longer than a busy Mac needs between two requests, and shorter than the session lives. */
const WAIT_MS = 30_000;
const HTTP_OK = 200;

afterEach(() => {
  vi.useRealTimers();
});

it("keeps a person signed in while a slow test runs", async () => {
  const { token } = signIn("slow.test@example.com");
  vi.useFakeTimers({ now: Date.now() + WAIT_MS, toFake: ["Date"] });
  const answer = await request("/api/me", { cookie: token });
  expect(answer.status).toBe(HTTP_OK);
});
