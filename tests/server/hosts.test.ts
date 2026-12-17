import { describe, expect, it, vi } from "vitest";
import { request } from "../support/app";
import { sessionToken } from "../support/clerk";

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) => (await import("../support/clerk-backend")).clerkBackendMock(await original()));

const authenticate = vi.hoisted(() => vi.fn());
vi.mock("@/server/clerk", async (original) => {
  const clerk = await original<typeof import("@/server/clerk")>();
  authenticate.mockImplementation(clerk.authenticate);
  return { ...clerk, authenticate };
});

const SITE = "https://agenticid.cloud";
const APP = "https://app.agenticid.cloud";
// A browser that is signed in on the app host also sends Clerk's cookie to the apex.
const visitor = { document: true, cookie: sessionToken({ sub: "user_hosts" }, -120) };

describe("apex", () => {
  it("passes the landing page and its files through without asking Clerk", async () => {
    authenticate.mockClear();
    for (const path of ["/", "/favicon.svg"]) {
      const res = await request(path, { origin: SITE, ...visitor });
      // The test app has no landing page route: 404 means no middleware answered for it.
      expect(res.status, path).toBe(404);
    }
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("sends app paths to the app host", async () => {
    const res = await request("/sign-in?email=a%40b.c", { origin: SITE, ...visitor });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${APP}/sign-in?email=a%40b.c`);
  });
});

describe("app host", () => {
  it("opens the app at its root", async () => {
    const res = await request("/", { origin: APP });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${APP}/app`);
  });

  it("serves its own paths, with Clerk", async () => {
    authenticate.mockClear();
    expect((await request("/api/me", { origin: APP })).status).toBe(401);
    expect(authenticate).toHaveBeenCalledOnce();
  });
});
