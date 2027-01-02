import { agents, apiKeys, workspaces } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { actorForKey } from "./actor";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const bearer = (key: string): string => `Bearer ${key}`;

it("names the agent, workspace and scopes behind a key", async () => {
  const { boss, workspaceId, suffix } = await newWorld();
  await expect(actorForKey(bearer(boss.key))).resolves.toEqual({
    workspaceId,
    workspaceSlug: `${suffix}-co`,
    mailDomain: "mail.agenticid.cloud",
    agentId: boss.id,
    keyId: `key_${boss.id}`,
    role: "admin",
    scopes: ["mail:self", "drive:self", "agents:write"],
  });
});

it("refuses a missing header, another scheme, a foreign key and a changed one", async () => {
  const { ann } = await newWorld();
  const { key } = ann;
  const headers = [undefined, "", key, `Basic ${key}`, bearer("sk_live_abc"), bearer(`${key}x`)];
  const found = await Promise.all(headers.map(async (header) => actorForKey(header)));
  expect(found).toEqual(headers.map(() => null));
});

it("refuses a revoked key, and leaves the other agents' keys alone", async () => {
  const { ann, bob } = await newWorld();
  await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.agentId, ann.id));
  await expect(actorForKey(bearer(ann.key))).resolves.toBeNull();
  await expect(actorForKey(bearer(bob.key))).resolves.toMatchObject({ agentId: bob.id });
});

it.each(["suspended", "deactivated"] as const)("refuses the key of a %s agent", async (status) => {
  const { ann } = await newWorld();
  await db.update(agents).set({ status }).where(eq(agents.id, ann.id));
  await expect(actorForKey(bearer(ann.key))).resolves.toBeNull();
});

it("refuses every key of a suspended workspace", async () => {
  const { ann, workspaceId } = await newWorld();
  await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, workspaceId));
  await expect(actorForKey(bearer(ann.key))).resolves.toBeNull();
});

it("gives no scope the agent does not hold, whatever the key was issued with", async () => {
  const { ann } = await newWorld();
  const scopes = "mail:self agents:write everything";
  await db.update(apiKeys).set({ scopes }).where(eq(apiKeys.agentId, ann.id));
  await expect(actorForKey(bearer(ann.key))).resolves.toMatchObject({ scopes: ["mail:self"] });
});

it("writes the last use once a minute", async () => {
  const { ann } = await newWorld();
  const lastUse = async (): Promise<Date | null | undefined> => {
    const [row] = await db.select().from(apiKeys).where(eq(apiKeys.agentId, ann.id));
    return row?.lastUsedAt;
  };
  await actorForKey(bearer(ann.key));
  const first = await lastUse();
  expect(first).toBeInstanceOf(Date);
  await actorForKey(bearer(ann.key));
  await expect(lastUse()).resolves.toEqual(first);
});
