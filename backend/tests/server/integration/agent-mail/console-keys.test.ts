import { apiKeys, auditLog } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken, signIn, testEnv } from "../../../support/clerk";
import { openOutbox } from "../../../support/mail-test";
import { results } from "./mail-output";
import { call } from "./mail-request";

const it = base.extend("outbox", { auto: true }, openOutbox);

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

const workspaceReply = z.object({ workspace: z.object({ id: z.string(), orgId: z.string() }) });
const namedKey = z.object({ key: z.string(), apiKey: z.object({ name: z.string() }) });
const scopedKey = z.object({
  key: z.string(),
  apiKey: z.object({ id: z.string(), scopes: z.array(z.string()) }),
});

// console keys

async function admin(
  sequence: number,
): Promise<{ workspaceId: string; admin: string; member: string }> {
  testEnv.WORKSPACE_CREATORS = "*";
  const who = signIn(`keys${sequence}@example.com`, "Ada", "Lovelace");
  const slug = `keys-team-${sequence}`;
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Keys ${sequence}`, slug }),
    headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
  });
  const { workspace } = workspaceReply.parse(await res.json());
  const token = (rol: string): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, rol },
    });
  await request("/api/agents", {
    cookie: token("admin"),
    method: "POST",
    body: JSON.stringify({ firstName: "Bot", lastName: "One", slug: "bot-one" }),
    headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
  });
  return { workspaceId: workspace.id, admin: token("admin"), member: token("member") };
}
const json = { origin: TEST_ORIGIN, "content-type": "application/json" };

it("bootstraps Admin from a human session and can recover after demotion", async () => {
  const t = await admin(1);
  const path = "/api/agents/bot-one/keys";
  const editRole = (cookie: string, role: string): ReturnType<typeof request> =>
    request(path, { cookie, method: "PATCH", headers: json, body: JSON.stringify({ role }) });
  const issue = await request(path, {
    cookie: t.admin,
    method: "POST",
    headers: json,
    body: JSON.stringify({ name: "Test recovery", role: "admin" }),
  });
  expect(issue.status).toBe(201);
  const { key, apiKey } = namedKey.parse(await issue.json());
  expect(apiKey.name).toBe("Test recovery");
  const inventory = await (await request("/keys", { cookie: t.admin })).text();
  expect(inventory).toContain("Test recovery");
  expect(inventory).not.toContain(key);
  expect(await (await request("/keys", { cookie: t.member })).text()).not.toContain(
    "Test recovery",
  );
  const current = async (): Promise<string> =>
    results.identity.parse((await call("GET", "/v1/me", { key })).data).agent.role;
  expect(await current()).toBe("admin");
  expect((await editRole(t.member, "agent")).status).toBe(403);
  expect((await editRole(t.admin, "agent")).status).toBe(200);
  expect(await current()).toBe("agent");
  expect((await editRole(t.admin, "admin")).status).toBe(200);
  expect(await current()).toBe("admin");
});

it("lets an admin issue a mail key once, use it, and revoke it", async () => {
  const t = await admin(2);
  const issued = await request("/api/agents/bot-one/keys", {
    cookie: t.admin,
    method: "POST",
    headers: json,
  });
  expect(issued.status).toBe(201);
  const { key, apiKey } = scopedKey.parse(await issued.json());
  expect(key).toMatch(/^ia_live_/);
  expect(apiKey.scopes).toEqual(["mail:self", "drive:self"]);
  expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(key);

  expect((await call("GET", "/v1/me/messages", { key })).status).toBe(200);
  expect(results.identity.parse((await call("GET", "/v1/me", { key })).data).scopes).toEqual([
    "mail:self",
    "drive:self",
  ]);
  expect((await call("GET", "/v1/agents/x/keys", { key })).status).toBe(403);

  const listed: unknown = await (
    await request("/api/agents/bot-one/keys", { cookie: t.admin })
  ).json();
  expect(JSON.stringify(listed)).not.toContain(key);
  expect(results.keys.parse(listed).apiKeys).toHaveLength(1);

  const revoked = await request(`/api/agents/bot-one/keys/${apiKey.id}`, {
    cookie: t.admin,
    method: "DELETE",
    headers: json,
  });
  expect(revoked.status).toBe(200);
  expect((await call("GET", "/v1/me/messages", { key })).status).toBe(401);
  const audit = (
    await db.select().from(auditLog).where(eq(auditLog.workspaceId, t.workspaceId))
  ).map((a) => a.action);
  expect(audit).toEqual(expect.arrayContaining(["api_key.issued", "api_key.revoked"]));
});

it("refuses members, other origins, unknown agents and allows more than five keys for an admin", async () => {
  const t = await admin(3);
  expect(
    (
      await request("/api/agents/bot-one/keys", {
        cookie: t.member,
        method: "POST",
        headers: json,
      })
    ).status,
  ).toBe(403);
  expect((await request("/api/agents/bot-one/keys", { cookie: t.member })).status).toBe(403);
  expect(
    (await request("/api/agents/bot-one/keys", { method: "POST", headers: json })).status,
  ).toBe(401);
  expect(
    (
      await request("/api/agents/bot-one/keys", {
        cookie: t.admin,
        method: "POST",
        headers: { ...json, origin: "https://evil.example" },
      })
    ).status,
  ).toBe(403);
  expect(
    (await request("/api/agents/nobody/keys", { cookie: t.admin, method: "POST", headers: json }))
      .status,
  ).toBe(404);
  for (let i = 0; i < 5; i++) {
    expect(
      (
        await request("/api/agents/bot-one/keys", {
          cookie: t.admin,
          method: "POST",
          headers: json,
        })
      ).status,
    ).toBe(201);
  }
  expect(
    (
      await request("/api/agents/bot-one/keys", {
        cookie: t.admin,
        method: "POST",
        headers: json,
      })
    ).status,
  ).toBe(201);
});
