import { describe, expect, it, vi } from "vitest";

import { expiredCookies, sessionCookieNames } from "@/server/sign-out";

import { request } from "../support/app";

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

describe("session cookie names", () => {
  it("lists every cookie except the sidebar's", () => {
    const header =
      "sidebar_state=false; __session=a; __session_lUHycNrx=b; __client_uat=0; __client_uat_lUHycNrx=0; clerk_active_context=x; other=1";
    expect(sessionCookieNames(header)).toEqual([
      "__session",
      "__session_lUHycNrx",
      "__client_uat",
      "__client_uat_lUHycNrx",
      "clerk_active_context",
      "other",
    ]);
    expect(sessionCookieNames(null)).toEqual([]);
  });

  it("expires each cookie host-only, for the host's domain and, in production, the parent domain", () => {
    expect(expiredCookies(["__session"], "localhost")).toHaveLength(2);
    const production = expiredCookies(["__session"], "app.agenticid.cloud");
    expect(production).toHaveLength(3);
    expect(production.every((c) => c.startsWith("__session=; Path=/; Max-Age=0"))).toBe(true);
    expect(production[1]).toContain("Domain=app.agenticid.cloud");
    expect(production[2]).toContain("Domain=agenticid.cloud");
  });
});

describe("GET /sign-out", () => {
  it("expires the session cookies and shows sign-in, without asking Clerk", async () => {
    authenticate.mockClear();
    const res = await request("/sign-out", {
      origin: "https://app.agenticid.cloud",
      headers: { cookie: "__session=stale; __client_uat=12; keep=1; sidebar_state=false" },
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/sign-in");
    const cleared = res.headers.getSetCookie();
    expect(cleared.filter((c) => c.startsWith("__session=;"))).toHaveLength(3);
    expect(cleared.filter((c) => c.startsWith("__client_uat=;"))).toHaveLength(3);
    expect(cleared.filter((c) => c.startsWith("keep=;"))).toHaveLength(3);
    expect(cleared.some((c) => c.startsWith("sidebar_state="))).toBe(false);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(authenticate).not.toHaveBeenCalled();
  });
});
