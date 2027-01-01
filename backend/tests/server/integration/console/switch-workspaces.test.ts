import "./setup";
import { agents, mailboxes } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";

const both = (org: string, ttlSeconds?: number): string =>
  sessionToken(
    {
      sub: "user_both",
      email: "both@example.com",
      first_name: "Bo",
      last_name: "Th",
      o: { id: `org_${org}`, rol: "admin" },
    },
    ttlSeconds,
  );
const readPage = async (path: string, org: string): Promise<string> =>
  (await request(path, { cookie: both(org), document: true })).text();

it("shows, downloads and writes only in the active one", async () => {
  for (const [active, other] of [
    ["beta", "alpha"],
    ["alpha", "beta"],
  ] as const) {
    for (const path of [
      "/",
      "/agents",
      `/agents/bot-${other}`,
      `/inbox?message=msg_${other}&agent=bot-${other}`,
      "/settings",
    ]) {
      const body = await readPage(path, active);
      expect(body).toContain(`Name ${active}`);
      expect(body).not.toMatch(
        new RegExp(`Name ${other}|Secret ${other}|Body of ${other}|\\.${other}@`),
      );
    }
    for (const file of [
      `/api/messages/msg_${other}/raw`,
      `/api/messages/msg_${other}/attachments/att_${other}`,
    ]) {
      expect((await request(file, { cookie: both(active) })).status).toBe(404);
    }
    expect(
      (await request(`/api/messages/msg_${active}/raw`, { cookie: both(active) })).status,
    ).toBe(200);
  }
});

it("adds an agent to the active one", async () => {
  const res = await request("/api/agents", {
    cookie: both("beta"),
    method: "POST",
    headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ firstName: "Second", lastName: "Home", slug: "second-home" }),
  });
  expect(await res.json()).toMatchObject({
    agent: { address: "second-home.beta@mail.agenticid.cloud" },
  });
  const [added] = await db.select().from(agents).where(eq(agents.slug, "second-home"));
  expect.assert(added);
  expect(added.workspaceId).toBe("ws_beta");
  await db.delete(mailboxes).where(eq(mailboxes.agentId, added.id));
  await db.delete(agents).where(eq(agents.id, added.id));
});

// Removal reaches the app with the next session token: Clerk issues one without the organization.
it("stops once the old session token has expired", async () => {
  expect((await request("/api/messages/msg_beta/raw", { cookie: both("beta", -120) })).status).toBe(
    401,
  );
});
