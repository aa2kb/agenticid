import { agents, auditLog } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { AGENT_LIMIT, AGENT_RESERVED_SLUGS } from "@/lib/agent/rules";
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

it("gives a manager the agent and its address, only there", async ({ our, beta }) => {
  const made = await createAgent(our.boss.key, "billing-bot", {
    title: "Billing",
    team: "Finance",
    managerId: our.boss.id,
  });
  expect(made.status).toBe(201);
  expect(made.cache).toBe("no-store");
  const { agent } = response.created.parse(made.data);
  expect(agent).toMatchObject({
    slug: "billing-bot",
    address: "billing-bot.alpha-co@mail.agenticid.cloud",
    managerId: our.boss.id,
    status: "active",
    manager: false,
  });
  await expect(findRecipient("billing-bot.alpha-co@mail.agenticid.cloud")).resolves.toMatchObject({
    workspaceId: our.workspaceId,
  });

  const own = await call("GET", "/v1/agents", { key: our.boss.key });
  expect(response.directory.parse(own.data).agents.map((entry) => entry.slug)).toEqual([
    "billing-bot",
    "boss",
    "worker",
  ]);
  const other = await call("GET", "/v1/agents", { key: beta.boss.key });
  expect(JSON.stringify(other.data)).not.toContain("billing-bot");

  const audit = await db.select().from(auditLog).where(eq(auditLog.targetId, agent.id));
  expect(audit).toMatchObject([
    {
      action: "agent.created",
      actorType: "agent",
      actorId: our.boss.id,
      workspaceId: our.workspaceId,
    },
  ]);
});

it("refuses a worker with 403, even for an invalid body", async ({ our }) => {
  const before = await state();
  for (const body of [{ slug: "sneaky", displayName: "Sneaky" }, { nonsense: true }]) {
    const refused = await call("POST", "/v1/agents", { key: our.worker.key, body });
    expect(refused).toMatchObject({ status: 403, data: { error: { code: "forbidden" } } });
  }
  expect(await state()).toEqual(before);
});

it.for([
  ["an upper-case slug", { slug: "Bad" }, 400],
  ["a slug with a dot", { slug: "a.b" }, 400],
  ["a slug ending in a hyphen", { slug: "bad-" }, 400],
  ["a slug of 32 characters", { slug: "a".repeat(32) }, 400],
  ["a name with a line break", { displayName: "two\nlines" }, 400],
  ["an attempt to grant a permission", { permissions: "agents:write" }, 400],
  ["a used slug", { slug: "worker" }, 409],
  ["a reserved address", { slug: "postmaster" }, 400],
  ["another workspace's manager", { managerId: "ag_beta_boss" }, 400],
  ["a manager that does not exist", { managerId: "ag_nobody" }, 400],
] as const)("rejects %s without side effects", async ([_label, change, status], { our }) => {
  const before = await state();
  const refused = await call("POST", "/v1/agents", {
    key: our.boss.key,
    body: { slug: "fine", displayName: "Fine", ...change },
  });
  expect(refused.status).toBe(status);
  expect(response.error.parse(refused.data).error.code).toMatch(
    /^(invalid_request|slug_taken|invalid_manager)$/,
  );
  expect(await state()).toEqual(before);
});

it("rejects a body that is not JSON", async ({ our }) => {
  await expect(call("POST", "/v1/agents", { key: our.boss.key, raw: "{" })).resolves.toMatchObject({
    status: 400,
    data: { error: { code: "invalid_request" } },
  });
  await expect(
    call("POST", "/v1/agents", { key: our.boss.key, raw: "slug=x", type: "text/plain" }),
  ).resolves.toMatchObject({ status: 415, data: { error: { code: "invalid_request" } } });
});

it("refuses reserved addresses and accepts ones such as support", async ({ our, beta }) => {
  const before = await state();
  for (const slug of AGENT_RESERVED_SLUGS) {
    await expect(createAgent(our.boss.key, slug)).resolves.toMatchObject({
      status: 400,
      data: { error: { code: "invalid_request", message: "slug: That address is reserved" } },
    });
  }
  expect(await state()).toEqual(before);
  for (const slug of ["support", "billing"]) {
    expect((await createAgent(beta.boss.key, slug)).status).toBe(201);
  }
});

it(`stops at ${AGENT_LIMIT} agents, deactivated ones included`, async ({ beta }) => {
  const full = await seed("full");
  const extra = Array.from({ length: AGENT_LIMIT - 3 }, (_, i) => ({
    id: `ag_full_${i}`,
    workspaceId: full.workspaceId,
    slug: `bot-${i}`,
    displayName: "Bot",
    createdAt: new Date(),
  }));
  for (const row of extra) await db.insert(agents).values(row);
  expect((await call("DELETE", "/v1/agents/ag_full_0", { key: full.boss.key })).status).toBe(200);
  expect((await createAgent(full.boss.key, "last-one")).status).toBe(201);

  const before = await state();
  await expect(createAgent(full.boss.key, "one-too-many")).resolves.toMatchObject({
    status: 409,
    data: { error: { code: "agent_limit" } },
  });
  expect(await state()).toEqual(before);
  // Another workspace is not affected.
  expect((await createAgent(beta.boss.key, "one-too-many")).status).toBe(201);
});

it("allows the same slug in another workspace", async ({ beta }) => {
  const made = await createAgent(beta.boss.key, "billing-bot");
  expect(response.created.parse(made.data).agent.address).toBe(
    "billing-bot.beta-co@mail.agenticid.cloud",
  );
});
