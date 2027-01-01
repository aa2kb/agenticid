/** The agent API with synthetic test keys in two workspaces (design handoff M1-S2). */
import { agents, apiKeys, auditLog, mailboxes, workspaces } from "@schema";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { AGENT_LIMIT, AGENT_RESERVED_SLUGS } from "@/lib/agent/rules";
import { actorForKey } from "@/server/keys/actor";
import { issueKey } from "@/server/keys/issue";
import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";
import { findRecipient } from "@/server/mail/recipients";

import { request } from "../support/app";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const now = new Date();

/** A workspace with one manager agent and one worker agent, each holding a test key. */
async function seed(name: string) {
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    createdAt: now,
  });
  const person = async (role: "boss" | "worker") => {
    const id = `ag_${name}_${role}`;
    const key = newKeySecret();
    const permissions = role === "boss" ? ("agents:write" as const) : ("" as const);
    await db.insert(agents).values({
      id,
      workspaceId,
      slug: role,
      displayName: role,
      role: role === "boss" ? "admin" : "agent",
      permissions,
      createdAt: now,
    });
    await db.insert(mailboxes).values({
      id: `mb_${id}`,
      workspaceId,
      agentId: id,
      address: `${role}.${name}-co@mail.agenticid.cloud`,
      createdAt: now,
    });
    const scopes = role === "boss" ? "mail:self drive:self agents:write" : "mail:self drive:self";
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes,
      createdAt: now,
    });
    return { id, key, keyId: `key_${id}` };
  };
  return { workspaceId, boss: await person("boss"), worker: await person("worker") };
}

let a: Awaited<ReturnType<typeof seed>>;
let b: Awaited<ReturnType<typeof seed>>;
beforeAll(async () => {
  a = await seed("alpha");
  b = await seed("beta");
});

type Call = {
  key?: string | undefined;
  body?: unknown;
  raw?: string | undefined;
  type?: string | undefined;
};

async function call(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  { key, body, raw, type = "application/json" }: Call = {},
) {
  const sent = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: sent === undefined ? undefined : { "content-type": type },
  });
  // The tests read whatever the API sent.
  return {
    status: response.status,
    cache: response.headers.get("cache-control"),
    data: (await response.json()) as any,
  };
}

/** Everything a refused request could have changed. */
const state = async () => ({
  agents: await db.select().from(agents),
  mailboxes: await db.select().from(mailboxes),
  keys: (await db.select().from(apiKeys).orderBy(apiKeys.id)).map(
    ({ lastUsedAt: _used, ...key }) => key,
  ),
  audit: (await db.select().from(auditLog)).length,
});

const create = (key: string, slug: string, extra: object = {}) =>
  call("POST", "/v1/agents", { key, body: { slug, displayName: slug, ...extra } });

describe("creating an agent", () => {
  it("gives a manager the agent and its address, visible in that workspace only", async () => {
    const made = await create(a.boss.key, "billing-bot", {
      title: "Billing",
      team: "Finance",
      managerId: a.boss.id,
    });
    expect(made.status).toBe(201);
    expect(made.cache).toBe("no-store");
    expect(made.data.agent).toMatchObject({
      slug: "billing-bot",
      address: "billing-bot.alpha-co@mail.agenticid.cloud",
      managerId: a.boss.id,
      status: "active",
      manager: false,
    });
    await expect(findRecipient("billing-bot.alpha-co@mail.agenticid.cloud")).resolves.toMatchObject(
      { workspaceId: a.workspaceId },
    );

    const own = await call("GET", "/v1/agents", { key: a.boss.key });
    expect(own.data.agents.map((x: { slug: string }) => x.slug)).toEqual([
      "billing-bot",
      "boss",
      "worker",
    ]);
    const other = await call("GET", "/v1/agents", { key: b.boss.key });
    expect(JSON.stringify(other.data)).not.toContain("billing-bot");

    const audit = await db.select().from(auditLog).where(eq(auditLog.targetId, made.data.agent.id));
    expect(audit).toMatchObject([
      {
        action: "agent.created",
        actorType: "agent",
        actorId: a.boss.id,
        workspaceId: a.workspaceId,
      },
    ]);
  });

  it("refuses a worker with 403 and changes nothing, even for an invalid body", async () => {
    const before = await state();
    for (const body of [{ slug: "sneaky", displayName: "Sneaky" }, { nonsense: true }]) {
      const refused = await call("POST", "/v1/agents", { key: a.worker.key, body });
      expect(refused).toMatchObject({ status: 403, data: { error: { code: "forbidden" } } });
    }
    expect(await state()).toEqual(before);
  });

  it.each([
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
  ])("rejects %s without side effects", async (_label, change, status) => {
    const before = await state();
    const refused = await call("POST", "/v1/agents", {
      key: a.boss.key,
      body: { slug: "fine", displayName: "Fine", ...change },
    });
    expect(refused.status).toBe(status);
    expect(refused.data.error.code).toMatch(/^(invalid_request|slug_taken|invalid_manager)$/);
    expect(await state()).toEqual(before);
  });

  it("rejects a body that is not JSON", async () => {
    await expect(call("POST", "/v1/agents", { key: a.boss.key, raw: "{" })).resolves.toMatchObject({
      status: 400,
      data: { error: { code: "invalid_request" } },
    });
    await expect(
      call("POST", "/v1/agents", { key: a.boss.key, raw: "slug=x", type: "text/plain" }),
    ).resolves.toMatchObject({ status: 415, data: { error: { code: "invalid_request" } } });
  });

  it("refuses every reserved address and accepts ordinary ones such as support", async () => {
    const before = await state();
    for (const slug of AGENT_RESERVED_SLUGS) {
      await expect(create(a.boss.key, slug)).resolves.toMatchObject({
        status: 400,
        data: { error: { code: "invalid_request", message: "slug: That address is reserved" } },
      });
    }
    expect(await state()).toEqual(before);
    for (const slug of ["support", "billing"]) {
      expect((await create(b.boss.key, slug)).status).toBe(201);
    }
  });

  it(`stops at ${AGENT_LIMIT} agents, deactivated ones included`, async () => {
    const full = await seed("full");
    const extra = Array.from({ length: AGENT_LIMIT - 3 }, (_, i) => ({
      id: `ag_full_${i}`,
      workspaceId: full.workspaceId,
      slug: `bot-${i}`,
      displayName: "Bot",
      createdAt: now,
    }));
    for (const row of extra) await db.insert(agents).values(row);
    expect((await call("DELETE", "/v1/agents/ag_full_0", { key: full.boss.key })).status).toBe(200);
    expect((await create(full.boss.key, "last-one")).status).toBe(201);

    const before = await state();
    await expect(create(full.boss.key, "one-too-many")).resolves.toMatchObject({
      status: 409,
      data: { error: { code: "agent_limit" } },
    });
    expect(await state()).toEqual(before);
    // Another workspace is not affected.
    expect((await create(b.boss.key, "one-too-many")).status).toBe(201);
  });

  it("allows the same slug in another workspace", async () => {
    const made = await create(b.boss.key, "billing-bot");
    expect(made.data.agent.address).toBe("billing-bot.beta-co@mail.agenticid.cloud");
  });
});

describe("who may read what", () => {
  it("lets a worker find colleagues, without learning who manages", async () => {
    await expect(call("GET", "/v1/me", { key: a.worker.key })).resolves.toMatchObject({
      status: 200,
      data: { agent: { id: a.worker.id, manager: false }, scopes: ["mail:self", "drive:self"] },
    });
    const listed = await call("GET", "/v1/agents", { key: a.worker.key });
    expect(listed.status).toBe(200);
    expect(listed.data.agents.map((x: { slug: string }) => x.slug)).toContain("boss");
    expect(
      listed.data.agents.every((x: { address: string }) =>
        x.address.endsWith(".alpha-co@mail.agenticid.cloud"),
      ),
    ).toBe(true);
    const colleague = await call("GET", `/v1/agents/${a.boss.id}`, { key: a.worker.key });
    expect(Object.keys(colleague.data.agent).sort()).toEqual([
      "address",
      "avatar",
      "createdAt",
      "displayName",
      "id",
      "managerId",
      "parent",
      "role",
      "slug",
      "status",
      "team",
      "teams",
      "title",
      "url",
    ]);
    for (const agent of listed.data.agents) {
      expect(Object.keys(agent).sort()).toEqual(Object.keys(colleague.data.agent).sort());
    }
    await expect(
      call("GET", `/v1/agents/${a.boss.id}`, { key: a.boss.key }),
    ).resolves.toMatchObject({ data: { agent: { manager: true } } });
  });

  it("keeps a worker out of other workspaces and other agents' keys", async () => {
    for (const path of [`/v1/agents/${b.worker.id}`, "/v1/agents/ag_nobody"]) {
      await expect(call("GET", path, { key: a.worker.key })).resolves.toMatchObject({
        status: 404,
        data: { error: { code: "not_found" } },
      });
    }
    for (const id of [a.boss.id, b.worker.id]) {
      await expect(
        call("GET", `/v1/agents/${id}/keys`, { key: a.worker.key }),
      ).resolves.toMatchObject({ status: 403 });
    }
  });

  it("answers a manager the same for another workspace's ids as for unknown ones, and changes nothing", async () => {
    const before = await state();
    const tries = [
      call("GET", `/v1/agents/${b.worker.id}`, { key: a.boss.key }),
      call("PATCH", `/v1/agents/${b.worker.id}`, {
        key: a.boss.key,
        body: { title: "Taken over" },
      }),
      call("DELETE", `/v1/agents/${b.worker.id}`, { key: a.boss.key }),
      call("GET", `/v1/agents/${b.worker.id}/keys`, { key: a.boss.key }),
      call("POST", `/v1/agents/${b.worker.id}/keys`, { key: a.boss.key }),
      call("DELETE", `/v1/keys/${b.worker.keyId}`, { key: a.boss.key }),
      call("GET", "/v1/agents/ag_nobody", { key: a.boss.key }),
    ];
    for (const result of await Promise.all(tries)) {
      expect(result).toMatchObject({
        status: 404,
        data: { error: { code: "not_found", message: "Not found" } },
      });
    }
    expect(await state()).toEqual(before);
  });

  it("refuses requests without a valid key", async () => {
    for (const key of [undefined, "ia_test_unknown", "not-a-key"]) {
      for (const path of ["/v1/me", "/v1/agents", `/v1/agents/${a.boss.id}`]) {
        await expect(call("GET", path, { key })).resolves.toMatchObject({
          status: 401,
          data: { error: { code: "unauthorized" } },
        });
      }
    }
  });
});

describe("changing an agent", () => {
  it("updates profile fields and keeps the address", async () => {
    const { data } = await create(a.boss.key, "editor");
    const path = `/v1/agents/${data.agent.id}`;
    const changed = await call("PATCH", path, {
      key: a.boss.key,
      body: { displayName: "Editor in chief", team: "Press", managerId: a.worker.id },
    });
    expect(changed.data.agent).toMatchObject({
      displayName: "Editor in chief",
      team: "Press",
      managerId: a.worker.id,
      address: "editor.alpha-co@mail.agenticid.cloud",
    });
    await expect(
      call("PATCH", path, { key: a.boss.key, body: { managerId: null } }),
    ).resolves.toMatchObject({ data: { agent: { managerId: null, team: "Press" } } });
    for (const body of [{}, { slug: "renamed" }, { status: "suspended" }]) {
      await expect(call("PATCH", path, { key: a.boss.key, body })).resolves.toMatchObject({
        status: 400,
      });
    }
    await expect(
      call("PATCH", path, { key: a.worker.key, body: { title: "x" } }),
    ).resolves.toMatchObject({ status: 403 });
  });

  it("rejects self-reporting, loops and foreign managers", async () => {
    const top = (await create(a.boss.key, "top")).data.agent;
    const middle = (await create(a.boss.key, "middle", { managerId: top.id })).data.agent;
    const bottom = (await create(a.boss.key, "bottom", { managerId: middle.id })).data.agent;
    const before = await state();
    for (const [managerId, code] of [
      [top.id, "invalid_manager"],
      [bottom.id, "manager_cycle"],
      [b.boss.id, "invalid_manager"],
    ]) {
      await expect(
        call("PATCH", `/v1/agents/${top.id}`, { key: a.boss.key, body: { managerId } }),
      ).resolves.toMatchObject({ status: 400, data: { error: { code } } });
    }
    expect(await state()).toEqual(before);
  });
});

describe("keys", () => {
  it("shows a new key once and stores only its hash", async () => {
    const issued = await call("POST", `/v1/agents/${a.worker.id}/keys`, { key: a.boss.key });
    expect(issued.status).toBe(201);
    expect(issued.cache).toBe("no-store");
    const { key, apiKey } = issued.data;
    expect(key).toMatch(/^ia_live_[\w-]{43}$/);
    expect(apiKey).toMatchObject({
      agentId: a.worker.id,
      scopes: ["mail:self", "drive:self"],
      revokedAt: null,
    });
    expect(key.startsWith(apiKey.prefix)).toBe(true);
    expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(key);
    expect(JSON.stringify(await db.select().from(auditLog))).not.toContain(key);

    await expect(call("GET", "/v1/me", { key })).resolves.toMatchObject({ status: 200 });
    const listed = await call("GET", `/v1/agents/${a.worker.id}/keys`, { key });
    expect(JSON.stringify(listed.data)).not.toContain(key);
    expect(JSON.stringify(listed.data)).not.toContain(await hashKey(key));
    expect(
      listed.data.apiKeys.find((k: { id: string }) => k.id === apiKey.id).lastUsedAt,
    ).not.toBeNull();
  });

  it("revokes for good, leaving other keys working", async () => {
    const first = (await call("POST", `/v1/agents/${a.worker.id}/keys`, { key: a.boss.key })).data;
    const second = (await call("POST", `/v1/agents/${a.worker.id}/keys`, { key: a.boss.key })).data;
    const revoked = await call("DELETE", `/v1/keys/${first.apiKey.id}`, { key: a.boss.key });
    expect(revoked.data.apiKey.revokedAt).not.toBeNull();
    const again = await call("DELETE", `/v1/keys/${first.apiKey.id}`, { key: a.boss.key });
    expect(again.data.apiKey.revokedAt).toBe(revoked.data.apiKey.revokedAt);
    await expect(call("GET", "/v1/me", { key: first.key })).resolves.toMatchObject({ status: 401 });
    await expect(call("GET", "/v1/me", { key: second.key })).resolves.toMatchObject({
      status: 200,
    });
  });

  it("keeps a worker away from other agents' keys", async () => {
    const before = await state();
    await expect(
      call("POST", `/v1/agents/${a.boss.id}/keys`, { key: a.worker.key }),
    ).resolves.toMatchObject({ status: 403 });
    for (const id of [a.boss.keyId, b.worker.keyId, "key_nothing"]) {
      await expect(call("DELETE", `/v1/keys/${id}`, { key: a.worker.key })).resolves.toMatchObject({
        status: 403,
      });
    }
    expect(await state()).toEqual(before);
  });

  it("rotates the caller's own key: the new one works, the old one stops, scopes stay", async () => {
    const { data } = await create(a.boss.key, "rotator");
    const old = (
      await call("POST", `/v1/agents/${data.agent.id}/keys`, {
        key: a.boss.key,
        body: { name: "Rotate", role: "admin" },
      })
    ).data.key;
    const rotated = await call("POST", `/v1/agents/${data.agent.id}/keys`, { key: old });
    expect(rotated).toMatchObject({
      status: 201,
      data: { apiKey: { scopes: ["mail:self", "drive:self"] } },
    });
    await expect(call("GET", "/v1/me", { key: old })).resolves.toMatchObject({ status: 401 });
    await expect(call("GET", "/v1/me", { key: rotated.data.key })).resolves.toMatchObject({
      status: 200,
    });
  });

  it("gives no successor to a key revoked while it was rotating", async () => {
    const issued = (
      await call("POST", `/v1/agents/${a.boss.id}/keys`, {
        key: a.boss.key,
        body: { name: "Disposable" },
      })
    ).data;
    const actor = await actorForKey(`Bearer ${issued.key}`);
    await call("DELETE", `/v1/keys/${issued.apiKey.id}`, { key: a.boss.key });
    const before = await state();
    await expect(issueKey(actor!, a.boss.id)).rejects.toMatchObject({ status: 401 });
    expect(await state()).toEqual(before);
  });

  it("drops manager rights as soon as the agent loses the permission", async () => {
    const c = await seed("gamma");
    await db.update(agents).set({ permissions: "" }).where(eq(agents.id, c.boss.id));
    await expect(call("GET", "/v1/me", { key: c.boss.key })).resolves.toMatchObject({
      data: { scopes: ["mail:self", "drive:self"] },
    });
    await expect(create(c.boss.key, "nope")).resolves.toMatchObject({ status: 403 });
  });

  it("stops every key of a suspended workspace", async () => {
    const d = await seed("delta");
    await db
      .update(workspaces)
      .set({ status: "suspended" })
      .where(eq(workspaces.id, d.workspaceId));
    await expect(call("GET", "/v1/me", { key: d.boss.key })).resolves.toMatchObject({
      status: 401,
    });
  });
});

describe("deactivating an agent", () => {
  it("keeps the agent, revokes its keys, refuses its mail, and is safe to repeat", async () => {
    const { data } = await create(a.boss.key, "leaver");
    const { key } = (await call("POST", `/v1/agents/${data.agent.id}/keys`, { key: a.boss.key }))
      .data;
    const path = `/v1/agents/${data.agent.id}`;
    await expect(call("DELETE", path, { key: a.worker.key })).resolves.toMatchObject({
      status: 403,
    });

    const gone = await call("DELETE", path, { key: a.boss.key });
    expect(gone).toMatchObject({
      status: 200,
      data: { agent: { status: "deactivated", address: "leaver.alpha-co@mail.agenticid.cloud" } },
    });
    const after = await state();
    await expect(call("DELETE", path, { key: a.boss.key })).resolves.toMatchObject({ status: 200 });
    expect(await state()).toEqual(after);

    await expect(call("GET", "/v1/me", { key })).resolves.toMatchObject({ status: 401 });
    await expect(findRecipient("leaver.alpha-co@mail.agenticid.cloud")).resolves.toBeUndefined();
    await expect(call("POST", `${path}/keys`, { key: a.boss.key })).resolves.toMatchObject({
      status: 409,
    });
    await expect(
      call("PATCH", path, { key: a.boss.key, body: { title: "x" } }),
    ).resolves.toMatchObject({ status: 409 });
    await expect(create(a.boss.key, "leaver")).resolves.toMatchObject({ status: 409 });
    await expect(create(a.boss.key, "orphan", { managerId: data.agent.id })).resolves.toMatchObject(
      { status: 400 },
    );
  });

  it("does not let a manager lock itself out", async () => {
    await expect(
      call("DELETE", `/v1/agents/${a.boss.id}`, { key: a.boss.key }),
    ).resolves.toMatchObject({ status: 409, data: { error: { code: "cannot_deactivate_self" } } });
  });
});

describe("API description", () => {
  const ROUTES = [
    "POST /api/webhooks/clerk",
    "GET /v1/workspace/availability",
    "GET /v1/workspace/address",
    "PATCH /v1/workspace/address",
    "GET /v1/workspace/branding",
    "PATCH /v1/workspace/branding",
    "GET /v1/workspace/logo/{token}",
    "GET /v1/repos/{id}/content",
    "GET /v1/keys",
    "GET /v1/me",
    "GET /v1/agents",
    "POST /v1/agents",
    "GET /v1/agents/{id}",
    "PATCH /v1/agents/{id}",
    "DELETE /v1/agents/{id}",
    "GET /v1/agents/{id}/keys",
    "POST /v1/agents/{id}/keys",
    "DELETE /v1/keys/{id}",
    "GET /v1/me/messages",
    "POST /v1/me/messages",
    "GET /v1/me/messages/{id}",
    "PATCH /v1/me/messages/{id}",
    "POST /v1/me/messages/{id}/reply",
    "GET /v1/me/messages/{id}/attachments/{attachmentId}",
    "GET /v1/me/threads",
    "GET /v1/me/threads/{id}",
    "GET /v1/drives",
    "POST /v1/drives",
    "GET /v1/drives/{id}",
    "PATCH /v1/drives/{id}",
    "POST /v1/drives/{id}/provision",
    "GET /v1/drives/{id}/nodes",
    "POST /v1/drives/{id}/folders",
    "POST /v1/drives/{id}/files",
    "GET /v1/drives/{id}/files/{nodeId}",
    "GET /v1/drives/{id}/files/{nodeId}/content",
    "GET /v1/drives/{id}/grants",
    "PUT /v1/drives/{id}/grants",
    "DELETE /v1/drives/{id}/grants/{grantId}",
    "GET /v1/drives/{id}/candidates",
    "POST /v1/drives/{id}/transfer",
    "GET /v1/databases",
    "GET /v1/databases/navigation",
    "POST /v1/databases",
    "GET /v1/databases/{id}",
    "PATCH /v1/databases/{id}",
    "POST /v1/databases/{id}/archive",
    "POST /v1/databases/{id}/provision",
    "GET /v1/databases/{id}/overview",
    "GET /v1/databases/{id}/usage",
    "GET /v1/databases/{id}/tables",
    "POST /v1/databases/{id}/tables",
    "GET /v1/databases/{id}/tables/{table}",
    "PATCH /v1/databases/{id}/tables/{table}",
    "POST /v1/databases/{id}/tables/{table}/archive",
    "GET /v1/databases/{id}/tables/{table}/fields",
    "POST /v1/databases/{id}/tables/{table}/fields",
    "GET /v1/databases/{id}/tables/{table}/fields/{field}",
    "PATCH /v1/databases/{id}/tables/{table}/fields/{field}",
    "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive",
    "GET /v1/databases/{id}/tables/{table}/rows",
    "POST /v1/databases/{id}/tables/{table}/rows",
    "GET /v1/databases/{id}/tables/{table}/rows/{row}",
    "PATCH /v1/databases/{id}/tables/{table}/rows/{row}",
    "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive",
    "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline",
    "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments",
    "GET /v1/databases/{id}/comments/{commentId}",
    "PATCH /v1/databases/{id}/comments/{commentId}",
    "DELETE /v1/databases/{id}/comments/{commentId}",
    "GET /v1/databases/{id}/grants",
    "POST /v1/databases/{id}/grants",
    "PATCH /v1/databases/{id}/grants/{grantId}",
    "DELETE /v1/databases/{id}/grants/{grantId}",
    "GET /v1/databases/{id}/candidates",
    "GET /v1/agents/{id}/profile",
    "GET /v1/agents/{id}/activity",
    "GET /v1/agents/{id}/activity/{eventId}",
    "PUT /v1/agents/{id}/avatar",
    "POST /v1/agents/{id}/avatar/randomize",
    "POST /v1/agents/{id}/reactivate",
    "GET /v1/repos",
    "POST /v1/repos",
    "GET /v1/repos/{id}",
    "GET /v1/repos/{id}/connection",
    "GET /v1/repos/{id}/branches",
    "GET /v1/repos/{id}/files",
    "GET /v1/repos/{id}/file",
    "GET /v1/repos/{id}/commits",
    "GET /v1/repos/{id}/commits/{sha}",
    "GET /v1/repos/{id}/access",
    "GET /v1/repos/{id}/access/candidates",
    "POST /v1/repos/{id}/access",
    "PATCH /v1/repos/{id}/access/{grantId}",
    "DELETE /v1/repos/{id}/access/{grantId}",
    "GET /v1/repos/{id}/tokens",
    "POST /v1/repos/{id}/tokens",
    "DELETE /v1/repos/{id}/tokens/{tokenId}",
    "GET /v1/repos/{id}/activity",
    "GET /v1/teams",
    "POST /v1/teams",
    "GET /v1/teams/{id}",
    "PATCH /v1/teams/{id}",
    "GET /v1/teams/{id}/members",
    "PATCH /v1/teams/{id}/members/{agentId}",
    "DELETE /v1/teams/{id}/members/{agentId}",
    "POST /v1/teams/{id}/leave",
    "GET /v1/teams/{id}/invitations",
    "POST /v1/teams/{id}/invitations",
    "POST /v1/teams/{id}/transfer",
    "POST /v1/teams/{id}/archive",
    "POST /v1/teams/{id}/restore",
    "GET /v1/teams/{id}/activity",
    "GET /v1/invitations",
    "GET /v1/invitations/{id}",
    "POST /v1/invitations/{id}/accept",
    "POST /v1/invitations/{id}/decline",
    "POST /v1/invitations/{id}/revoke",
    "GET /v1/calendar/events",
    "POST /v1/calendar/events",
    "GET /v1/calendar/events/{id}",
    "PATCH /v1/calendar/events/{id}",
    "DELETE /v1/calendar/events/{id}",
    "POST /v1/calendar/events/{id}/respond",
    "POST /v1/calendar/rsvp/{token}",
    "GET /v1/calendar/invitations",
    "GET /v1/calendar/rsvp/{token}",
    "GET /v1/calendar/task-deadlines",
    "GET /v1/search",
    "GET /v1/items/resolve",
    "GET /v1/items/comments",
    "POST /v1/items/comments",
    "PATCH /v1/items/comments/{commentId}",
    "DELETE /v1/items/comments/{commentId}",
    "GET /v1/tasks/lists",
    "POST /v1/tasks/lists",
    "GET /v1/tasks/teams",
    "GET /v1/tasks/lists/{id}",
    "PATCH /v1/tasks/lists/{id}",
    "DELETE /v1/tasks/lists/{id}",
    "GET /v1/tasks",
    "POST /v1/tasks",
    "GET /v1/tasks/{id}",
    "PATCH /v1/tasks/{id}",
    "DELETE /v1/tasks/{id}",
  ];

  it("lists every route in OpenAPI and llms.txt", async () => {
    const { data } = await call("GET", "/v1/openapi.json");
    const documented = Object.entries(data.paths).flatMap(([path, ops]) =>
      Object.keys(ops as object).map((m) => `${m.toUpperCase()} ${path}`),
    );
    expect(documented.sort()).toEqual([...ROUTES].sort());
    const text = await (await request("/llms.txt")).text();
    for (const route of ROUTES) expect(text).toContain(`- ${route}:`);
  });

  it("describes the reserved addresses and the agent limit", async () => {
    const { data } = await call("GET", "/v1/openapi.json");
    expect(data.paths["/v1/agents"].post.description).toContain("agent_limit");
    expect(data.components.schemas.AgentInput.properties.slug.description).toContain("postmaster");
  });

  it("answers unknown paths with the standard error", async () => {
    await expect(call("GET", "/v1/nothing")).resolves.toMatchObject({
      status: 404,
      data: { error: { code: "not_found" } },
    });
  });
});
