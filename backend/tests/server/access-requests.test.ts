/** The waiting list: anyone can ask, once per email, and /sign-up and /pricing lead there instead of a 404. */
import { accessRequests } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { HOURLY_CEILING, requestAccess } from "@/server/access-requests";

import { request, TEST_ORIGIN } from "../support/app";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };
const ask = (body: unknown, headers: Record<string, string> = JSON_HEADERS) =>
  request("/api/access-requests", { method: "POST", body: JSON.stringify(body), headers });
const rowOf = async (email: string) =>
  (await db.select().from(accessRequests).where(eq(accessRequests.email, email)))[0];

describe("POST /api/access-requests", () => {
  it("needs no sign-in and stores the email in lower case", async () => {
    const res = await ask({
      email: " Visitor@Example.com ",
      name: " Vi Sitor ",
      company: "Acme",
      note: "Billing agents",
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(await rowOf("visitor@example.com")).toMatchObject({
      name: "Vi Sitor",
      company: "Acme",
      note: "Billing agents",
    });
  });

  it("asking again updates the same row and answers the same", async () => {
    await ask({ email: "twice@example.com", name: "First" });
    const again = await ask({ email: "TWICE@example.com", name: "Second", note: "More" });
    expect(again.status).toBe(201);
    const rows = await db
      .select()
      .from(accessRequests)
      .where(eq(accessRequests.email, "twice@example.com"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Second", note: "More" });
  });

  it.each([
    [{ email: "nobody" }, "Enter a valid email address"],
    [{}, "Enter a valid email address"],
    [{ email: "a@example.com", note: "x".repeat(501) }, "The note can have at most 500 characters"],
    [{ email: "a@example.com", name: "x".repeat(81) }, "Name can have at most 80 characters"],
  ])("rejects %j", async (body, message) => {
    const res = await ask(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: "invalid_request", message } });
  });

  it("refuses another origin and non-JSON bodies", async () => {
    expect(
      (
        await ask(
          { email: "a@example.com" },
          { origin: "https://evil.example", "content-type": "application/json" },
        )
      ).status,
    ).toBe(403);
    expect(
      (await ask({ email: "a@example.com" }, { origin: TEST_ORIGIN, "content-type": "text/plain" }))
        .status,
    ).toBe(415);
    expect(await rowOf("a@example.com")).toBeUndefined();
  });

  it("stops new people when the hourly ceiling is reached, but not the clock after it", async () => {
    const now = new Date("2026-12-09T12:00:00Z");
    for (let i = 0; i < HOURLY_CEILING; i++) {
      await requestAccess({ email: `bulk${i}@example.com` }, now);
    }
    const refused = await requestAccess({ email: "late@example.com" }, now);
    expect(refused).toMatchObject({ status: 429, body: { error: { code: "rate_limited" } } });
    const later = await requestAccess(
      { email: "late@example.com" },
      new Date(now.getTime() + 61 * 60 * 1000),
    );
    expect(later.status).toBe(201);
  });
});

describe("pages that used to be 404", () => {
  it.each(["/sign-up", "/pricing"])("%s leads to the waiting list", async (path) => {
    const res = await request(path, { document: true });
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get("location") ?? "", TEST_ORIGIN).pathname).toBe(
      "/request-access",
    );
  });
});
