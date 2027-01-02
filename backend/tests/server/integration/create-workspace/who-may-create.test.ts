import "./setup";
import { describe, expect, it } from "vitest";

import { request, TEST_ORIGIN } from "../../../support/app";
import { testEnv } from "../../../support/clerk";
import { clerkDouble } from "./clerk-double";
import { JSON_HEADERS, createWorkspace, person } from "./founder";

describe("POST /api/workspaces", () => {
  it.each([
    ["", 403],
    ["someone-else@example.com", 403],
  ])("is closed unless the signed-in email is listed (%j)", async (creators, status) => {
    testEnv.WORKSPACE_CREATORS = creators;
    const res = await createWorkspace(person(), {
      name: "Closed",
      slug: "closed-co",
      email: "someone-else@example.com",
    });
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
    expect(clerkDouble.createOrganization).not.toHaveBeenCalled();
  });

  it("is closed when WORKSPACE_CREATORS is not set, and open to a listed email in any case", async () => {
    const ada = person();
    testEnv.WORKSPACE_CREATORS = undefined;
    expect((await createWorkspace(ada, { name: "Listed", slug: "listed-co" })).status).toBe(403);
    testEnv.WORKSPACE_CREATORS = `other@example.com, ${ada.email.toUpperCase()}`;
    expect((await createWorkspace(ada, { name: "Listed", slug: "listed-co" })).status).toBe(201);
  });

  it("needs a session, this app's Origin and a JSON body", async () => {
    const ada = person();
    const input = { name: "Acme", slug: "origin-co" };
    const anonymous = await request("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(input),
      headers: JSON_HEADERS,
    });
    expect(anonymous.status).toBe(401);
    for (const [headers, status] of [
      [{ "content-type": "application/json" }, 403],
      [{ ...JSON_HEADERS, origin: "https://evil.example" }, 403],
      [{ origin: TEST_ORIGIN, "content-type": "text/plain" }, 415],
    ] as const) {
      expect((await createWorkspace(ada, input, headers)).status).toBe(status);
    }
    expect(clerkDouble.createOrganization).not.toHaveBeenCalled();
  });

  it.each(["ab", "-abc", "abc-", "a.b", "under_score", "admin", "aa2kb", "x".repeat(33)])(
    "refuses the address %j",
    async (slug) => {
      const res = await createWorkspace(person(), { name: "Acme", slug });
      expect(res.status).toBe(400);
      expect(clerkDouble.createOrganization).not.toHaveBeenCalled();
    },
  );
});
