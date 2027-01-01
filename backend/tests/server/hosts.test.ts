import { describe, expect, it, vi } from "vitest";

import { request } from "../support/app";
import { sessionToken, signIn } from "../support/clerk";

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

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
    // "/" on the apex is the landing Worker's page; should it reach this Worker, it is a real 404, never the console or a redirect to it.
    const home = await request("/", { origin: SITE, ...visitor });
    expect(home.status).toBe(404);
    expect(home.headers.get("location")).toBeNull();
    // The test app has no static files: 404 means no middleware answered for it.
    expect((await request("/favicon.svg", { origin: SITE, ...visitor })).status).toBe(404);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("sends app paths to the app host", async () => {
    const res = await request("/sign-in?email=a%40b.c", { origin: SITE, ...visitor });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${APP}/sign-in?email=a%40b.c`);
    const screen = await request("/repositories?x=1", { origin: SITE, ...visitor });
    expect(screen.headers.get("location")).toBe(`${APP}/repositories?x=1`);
  });

  it("answers the retired /app paths with a 404, never sending them on", async () => {
    for (const path of ["/app", "/app/", "/app/inbox?view=all"]) {
      const res = await request(path, { origin: SITE, ...visitor });
      expect(res.status, path).toBe(404);
      expect(res.headers.get("location"), path).toBeNull();
    }
  });
});

describe("app host", () => {
  it("is the console at its root: visitors go to sign-in and back to it", async () => {
    const res = await request("/", { origin: APP });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/sign-in?redirect=%2F");
    for (const path of ["/app", "/app/settings"]) {
      expect((await request(path, { origin: APP })).status, path).toBe(404);
    }
  });

  it("sends the landing site's pages to the apex", async () => {
    for (const path of ["/about", "/notes", "/blog", "/blog/rss.xml"]) {
      const res = await request(path, { origin: APP });
      expect(res.status, path).toBe(301);
      expect(res.headers.get("location"), path).toBe(`${SITE}${path}`);
    }
  });

  it("serves its own paths, with Clerk", async () => {
    authenticate.mockClear();
    expect((await request("/api/me", { origin: APP })).status).toBe(401);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });
});

describe("screen API", () => {
  it.each([
    "agents",
    "search",
    "inbox",
    "drive",
    "databases",
    "repositories",
    "calendar",
    "tasks",
    "keys",
    "settings",
  ])("serves signed-in %s data after the page guard runs", async (screen) => {
    const who = signIn("reader@example.com");
    const res = await request(`/api/console/${screen}?q=hello`, {
      origin: APP,
      cookie: who.token,
      document: true,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toMatchObject({
      props: { console: expect.any(Object) },
      shared: { user: { email: who.email } },
    });
  });

  it("keeps guards and query strings on the screen URL", async () => {
    for (const path of ["", "/agents?q=a%20b"]) {
      const res = await request(`/api/console${path}`, { origin: APP });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe(
        `/sign-in?${new URLSearchParams({ redirect: path || "/" })}`,
      );
    }
  });

  it("serves only projected props and public session state, without caching", async () => {
    const res = await request("/api/console/sign-in?redirect=/app/x", { origin: APP });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toMatchObject({
      props: { email: "", redirectTo: "/" },
      shared: { user: null },
    });
  });
});
