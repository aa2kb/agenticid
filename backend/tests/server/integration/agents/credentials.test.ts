import { agents, apiKeys, auditLog, workspaces } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { actorForKey } from "@/server/keys/actor";
import { hashKey } from "@/server/keys/hash-key";
import { issueKey } from "@/server/keys/issue-key";
import { findRecipient } from "@/server/mail/recipients";

import { agentClient } from "./agent-client";
import { response } from "./agent-response";
import { state } from "./agent-state";
import { seed } from "./seed-agents";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const withOur = base.extend("our", { scope: "file", auto: true }, () => seed("alpha"));
const it = withOur.extend("beta", { scope: "file", auto: true }, () => seed("beta"));
const { call, createAgent } = agentClient;

it("shows a new key once and stores only its hash", async ({ our }) => {
  const issued = await call("POST", `/v1/agents/${our.worker.id}/keys`, {
    key: our.boss.key,
  });
  expect(issued.status).toBe(201);
  expect(issued.cache).toBe("no-store");
  const { key, apiKey } = response.issued.parse(issued.data);
  expect(key).toMatch(/^ia_live_[\w-]{43}$/);
  expect(apiKey).toMatchObject({
    agentId: our.worker.id,
    scopes: ["mail:self", "drive:self"],
    revokedAt: null,
  });
  expect(key.startsWith(apiKey.prefix)).toBe(true);
  expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(key);
  expect(JSON.stringify(await db.select().from(auditLog))).not.toContain(key);

  await expect(call("GET", "/v1/me", { key })).resolves.toMatchObject({ status: 200 });
  const listed = await call("GET", `/v1/agents/${our.worker.id}/keys`, { key });
  expect(JSON.stringify(listed.data)).not.toContain(key);
  expect(JSON.stringify(listed.data)).not.toContain(await hashKey(key));
  const used = response.keys.parse(listed.data).apiKeys.find((entry) => entry.id === apiKey.id);
  if (!used) throw new Error("Issued key missing from inventory");
  expect(used.lastUsedAt).not.toBeNull();
});

it("revokes for good, leaving other keys working", async ({ our }) => {
  const first = response.issued.parse(
    (await call("POST", `/v1/agents/${our.worker.id}/keys`, { key: our.boss.key })).data,
  );
  const second = response.issued.parse(
    (await call("POST", `/v1/agents/${our.worker.id}/keys`, { key: our.boss.key })).data,
  );
  const revoked = await call("DELETE", `/v1/keys/${first.apiKey.id}`, { key: our.boss.key });
  expect(response.revoked.parse(revoked.data).apiKey.revokedAt).not.toBeNull();
  const again = await call("DELETE", `/v1/keys/${first.apiKey.id}`, { key: our.boss.key });
  expect(response.revoked.parse(again.data).apiKey.revokedAt).toBe(
    response.revoked.parse(revoked.data).apiKey.revokedAt,
  );
  await expect(call("GET", "/v1/me", { key: first.key })).resolves.toMatchObject({ status: 401 });
  await expect(call("GET", "/v1/me", { key: second.key })).resolves.toMatchObject({
    status: 200,
  });
});

it("keeps a worker away from other agents' keys", async ({ our, beta }) => {
  const before = await state();
  await expect(
    call("POST", `/v1/agents/${our.boss.id}/keys`, { key: our.worker.key }),
  ).resolves.toMatchObject({ status: 403 });
  for (const id of [our.boss.keyId, beta.worker.keyId, "key_nothing"]) {
    await expect(call("DELETE", `/v1/keys/${id}`, { key: our.worker.key })).resolves.toMatchObject({
      status: 403,
    });
  }
  expect(await state()).toEqual(before);
});

it("rotates the caller's own key and keeps its scopes", async ({ our }) => {
  const { agent } = response.created.parse((await createAgent(our.boss.key, "rotator")).data);
  const old = response.issued.parse(
    (
      await call("POST", `/v1/agents/${agent.id}/keys`, {
        key: our.boss.key,
        body: { name: "Rotate", role: "admin" },
      })
    ).data,
  ).key;
  const rotated = await call("POST", `/v1/agents/${agent.id}/keys`, { key: old });
  expect(rotated).toMatchObject({
    status: 201,
    data: { apiKey: { scopes: ["mail:self", "drive:self"] } },
  });
  await expect(call("GET", "/v1/me", { key: old })).resolves.toMatchObject({ status: 401 });
  await expect(
    call("GET", "/v1/me", { key: response.issued.parse(rotated.data).key }),
  ).resolves.toMatchObject({
    status: 200,
  });
});

it("gives no successor to a key revoked while it was rotating", async ({ our }) => {
  const issued = response.issued.parse(
    (
      await call("POST", `/v1/agents/${our.boss.id}/keys`, {
        key: our.boss.key,
        body: { name: "Disposable" },
      })
    ).data,
  );
  const actor = await actorForKey(`Bearer ${issued.key}`);
  await call("DELETE", `/v1/keys/${issued.apiKey.id}`, { key: our.boss.key });
  const before = await state();
  if (!actor) throw new Error("Expected a valid actor before revocation");
  await expect(issueKey(actor, our.boss.id)).rejects.toMatchObject({ status: 401 });
  expect(await state()).toEqual(before);
});

it("drops manager rights as soon as the agent loses the permission", async () => {
  const gamma = await seed("gamma");
  await db.update(agents).set({ permissions: "" }).where(eq(agents.id, gamma.boss.id));
  await expect(call("GET", "/v1/me", { key: gamma.boss.key })).resolves.toMatchObject({
    data: { scopes: ["mail:self", "drive:self"] },
  });
  await expect(createAgent(gamma.boss.key, "nope")).resolves.toMatchObject({ status: 403 });
});

it("stops every key of a suspended workspace", async () => {
  const delta = await seed("delta");
  await db
    .update(workspaces)
    .set({ status: "suspended" })
    .where(eq(workspaces.id, delta.workspaceId));
  await expect(call("GET", "/v1/me", { key: delta.boss.key })).resolves.toMatchObject({
    status: 401,
  });
});

it("keeps the agent, ends its keys and mail, and is safe to repeat", async ({ our }) => {
  const { agent } = response.created.parse((await createAgent(our.boss.key, "leaver")).data);
  const { key } = response.issued.parse(
    (await call("POST", `/v1/agents/${agent.id}/keys`, { key: our.boss.key })).data,
  );
  const path = `/v1/agents/${agent.id}`;
  await expect(call("DELETE", path, { key: our.worker.key })).resolves.toMatchObject({
    status: 403,
  });

  const gone = await call("DELETE", path, { key: our.boss.key });
  expect(gone).toMatchObject({
    status: 200,
    data: { agent: { status: "deactivated", address: "leaver.alpha-co@mail.agenticid.cloud" } },
  });
  const after = await state();
  await expect(call("DELETE", path, { key: our.boss.key })).resolves.toMatchObject({
    status: 200,
  });
  expect(await state()).toEqual(after);

  await expect(call("GET", "/v1/me", { key })).resolves.toMatchObject({ status: 401 });
  await expect(findRecipient("leaver.alpha-co@mail.agenticid.cloud")).resolves.toBeUndefined();
  await expect(call("POST", `${path}/keys`, { key: our.boss.key })).resolves.toMatchObject({
    status: 409,
  });
  await expect(
    call("PATCH", path, { key: our.boss.key, body: { title: "x" } }),
  ).resolves.toMatchObject({ status: 409 });
  await expect(createAgent(our.boss.key, "leaver")).resolves.toMatchObject({ status: 409 });
  await expect(createAgent(our.boss.key, "orphan", { managerId: agent.id })).resolves.toMatchObject(
    {
      status: 400,
    },
  );
});

it("does not let a manager lock itself out", async ({ our }) => {
  await expect(
    call("DELETE", `/v1/agents/${our.boss.id}`, { key: our.boss.key }),
  ).resolves.toMatchObject({ status: 409, data: { error: { code: "cannot_deactivate_self" } } });
});
