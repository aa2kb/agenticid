import "./setup";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { request } from "../../../support/app";
import { sessionToken, signIn } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";

const email = (name: string): string => `${uniqueName(name)}@example.com`;
const signedInUser = z.looseObject({ user: z.looseObject({ id: z.string() }) });

/** The signed-in person as the server knows them. */
async function me(token: string): Promise<{ id: string }> {
  const response = await request("/api/me", { bearer: token });
  return signedInUser.parse(await response.json()).user;
}

/** A session that ended two minutes ago. */
function expiredSession(): string {
  return sessionToken({ sub: "user_old", email: email("old") }, -120);
}

describe("GET /api/me", () => {
  it("rejects requests without a session", async () => {
    const res = await request("/api/me");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: "Sign in required" },
    });
  });

  it("returns the signed-in user for a Bearer token and for the session cookie", async () => {
    const ana = signIn("me-route@example.com", "Ana", "Silva");
    const bearer = await request("/api/me", { bearer: ana.token });
    expect(bearer.status).toBe(200);
    expect(await bearer.json()).toMatchObject({
      user: { email: ana.email, firstName: "Ana", lastName: "Silva" },
    });
    const cookie = await request("/api/me", { cookie: ana.token });
    expect(cookie.status).toBe(200);
  });
});

describe("Clerk session to users row", () => {
  it("creates the user on the first request and reuses it afterwards", async () => {
    const ana = signIn(email("ana"), "Ana", "Silva");
    const first = await me(ana.token);
    expect(first).toMatchObject({ email: ana.email, firstName: "Ana", lastName: "Silva" });
    expect(first.id).toMatch(/^us_/);
    expect((await me(signIn(ana.email, "Ana", "Silva").token)).id).toBe(first.id);
  });

  it("follows email and name changes made in Clerk", async () => {
    const pia = signIn(email("pia"), "Pia", "Lang");
    const id = (await me(pia.token)).id;
    const moved = email("pia.new");
    const claims = { sub: pia.clerkUserId, email: moved };
    const token = sessionToken({ ...claims, first_name: " Pia ", last_name: "Lang-Berg" });
    expect(await me(token)).toMatchObject({
      id,
      email: moved,
      firstName: "Pia",
      lastName: "Lang-Berg",
    });
  });

  it("keeps the old email when another user already has the new one", async () => {
    const taken = signIn(email("taken"));
    await me(taken.token);
    const ola = signIn(email("ola"));
    const id = (await me(ola.token)).id;
    const claims = { sub: ola.clerkUserId, email: taken.email };
    const token = sessionToken({ ...claims, first_name: "Test", last_name: "User" });
    expect(await me(token)).toMatchObject({
      id,
      email: ola.email,
    });
  });

  it("refuses invalid, expired, pending and incomplete tokens", async () => {
    const claims = { sub: "user_x1", email: email("x") };
    const status = async (token: string): Promise<number> =>
      (await request("/api/me", { bearer: token })).status;
    expect(await status("not-a-token")).toBe(401);
    expect(await status(sessionToken(claims, -120))).toBe(401);
    expect(await status(sessionToken({ ...claims, sts: "pending" }))).toBe(401);
    expect(await status(sessionToken({ sub: "user_x2" }))).toBe(401);
    expect(await status(sessionToken(claims))).toBe(200);
  });
});

describe("pages", () => {
  it("sends visitors of the console home to sign-in and back afterwards", async () => {
    const res = await request("/?tab=1", { document: true });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/sign-in?redirect=%2F%3Ftab%3D1");
  });

  it("opens the console home and inbox for the signed-in user", async () => {
    const cookie = signIn(email("page"), "Page", "User").token;
    const res = await request("/", { cookie, document: true });
    expect(await res.json()).toMatchObject({
      console: { mode: "live" },
      home: { agentCount: 0, messageCount: 0 },
    });
    const inbox = await request("/inbox", { cookie, document: true });
    expect(await inbox.json()).toMatchObject({
      console: { mode: "live", workspaceName: null, account: { name: "Page User" } },
    });
  });

  it("refreshes an expired session cookie through Clerk's handshake", async () => {
    const res = await request("/", { cookie: expiredSession(), document: true });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(
      /^https:\/\/clerk\.example\.com\/v1\/client\/handshake\?/,
    );
  });

  it("skips the sign-in page for signed-in users with a name", async () => {
    const res = await request("/sign-in?redirect=%2Fsettings", {
      cookie: signIn(email("back")).token,
      document: true,
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/settings");
  });

  it("passes the pre-filled email and redirect target to the sign-in page", async () => {
    const res = await request("/sign-in?email=me%40example.com", { document: true });
    expect(await res.json()).toEqual({ email: "me@example.com", redirectTo: "/" });
  });

  it("answers the retired /app paths with a 404 in every session state, never a redirect or a handshake", async () => {
    const fresh = signIn(email("retired")).token;
    const stale = expiredSession();
    for (const path of ["/app", "/app/", "/app/inbox?view=all", "/app/items/task/tk_1"]) {
      for (const cookie of [undefined, fresh, stale]) {
        const res = await request(path, { cookie, document: true });
        expect(res.status, `${path} ${cookie ? "signed in" : "signed out"}`).toBe(404);
        expect(res.headers.get("location")).toBeNull();
      }
    }
  });
});
