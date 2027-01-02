/** The waiting list: anyone can ask, once per email, and /sign-up and /pricing lead there instead of a 404. */
import "./setup";
import { accessRequests } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { request, TEST_ORIGIN } from "../../../support/app";

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

/** Sends one request for access. */
async function ask(
  body: unknown,
  headers: Record<string, string> = JSON_HEADERS,
): Promise<Response> {
  return request("/api/access-requests", { method: "POST", body: JSON.stringify(body), headers });
}

/** The waiting list's rows for one address. */
function rowsOf(email: string): Promise<(typeof accessRequests.$inferSelect)[]> {
  return db.select().from(accessRequests).where(eq(accessRequests.email, email));
}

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
    expect((await rowsOf("visitor@example.com"))[0]).toMatchObject({
      name: "Vi Sitor",
      company: "Acme",
      note: "Billing agents",
    });
  });

  it("asking again updates the same row and answers the same", async () => {
    await ask({ email: "twice@example.com", name: "First" });
    const again = await ask({ email: "TWICE@example.com", name: "Second", note: "More" });
    expect(again.status).toBe(201);
    const rows = await rowsOf("twice@example.com");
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
    expect(await rowsOf("a@example.com")).toEqual([]);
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
