import { expect, it as base, vi } from "vitest";

import { agentClient } from "./agent-client";
import { response } from "./agent-response";
import { state } from "./agent-state";
import { seed } from "./seed-agents";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const withOur = base.extend("our", { scope: "file", auto: true }, () => seed("alpha"));
const it = withOur.extend("beta", { scope: "file", auto: true }, () => seed("beta"));
const { call, createAgent } = agentClient;

it("lets a worker find colleagues, without learning who manages", async ({ our }) => {
  await expect(call("GET", "/v1/me", { key: our.worker.key })).resolves.toMatchObject({
    status: 200,
    data: { agent: { id: our.worker.id, manager: false }, scopes: ["mail:self", "drive:self"] },
  });
  const listed = await call("GET", "/v1/agents", { key: our.worker.key });
  expect(listed.status).toBe(200);
  const directory = response.directory.parse(listed.data).agents;
  expect(directory.map((entry) => entry.slug)).toContain("boss");
  expect(
    directory.every((entry) => entry.address?.endsWith(".alpha-co@mail.agenticid.cloud")),
  ).toBe(true);
  const colleague = await call("GET", `/v1/agents/${our.boss.id}`, { key: our.worker.key });
  const fields = Object.keys(response.colleague.parse(colleague.data).agent).toSorted();
  expect(fields).toEqual([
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
  for (const agent of directory) {
    expect(Object.keys(agent).toSorted()).toEqual(fields);
  }
  await expect(
    call("GET", `/v1/agents/${our.boss.id}`, { key: our.boss.key }),
  ).resolves.toMatchObject({ data: { agent: { manager: true } } });
});

it("keeps a worker out of other workspaces and other agents' keys", async ({ our, beta }) => {
  for (const path of [`/v1/agents/${beta.worker.id}`, "/v1/agents/ag_nobody"]) {
    await expect(call("GET", path, { key: our.worker.key })).resolves.toMatchObject({
      status: 404,
      data: { error: { code: "not_found" } },
    });
  }
  for (const id of [our.boss.id, beta.worker.id]) {
    await expect(
      call("GET", `/v1/agents/${id}/keys`, { key: our.worker.key }),
    ).resolves.toMatchObject({ status: 403 });
  }
});

it("answers the same for another workspace's ids as for unknown ones", async ({ our, beta }) => {
  const before = await state();
  const tries = [
    call("GET", `/v1/agents/${beta.worker.id}`, { key: our.boss.key }),
    call("PATCH", `/v1/agents/${beta.worker.id}`, {
      key: our.boss.key,
      body: { title: "Taken over" },
    }),
    call("DELETE", `/v1/agents/${beta.worker.id}`, { key: our.boss.key }),
    call("GET", `/v1/agents/${beta.worker.id}/keys`, { key: our.boss.key }),
    call("POST", `/v1/agents/${beta.worker.id}/keys`, { key: our.boss.key }),
    call("DELETE", `/v1/keys/${beta.worker.keyId}`, { key: our.boss.key }),
    call("GET", "/v1/agents/ag_nobody", { key: our.boss.key }),
  ];
  for (const result of await Promise.all(tries)) {
    expect(result).toMatchObject({
      status: 404,
      data: { error: { code: "not_found", message: "Not found" } },
    });
  }
  expect(await state()).toEqual(before);
});

it("refuses requests without a valid key", async ({ our }) => {
  for (const key of [undefined, "ia_test_unknown", "not-a-key"]) {
    for (const path of ["/v1/me", "/v1/agents", `/v1/agents/${our.boss.id}`]) {
      await expect(call("GET", path, { key })).resolves.toMatchObject({
        status: 401,
        data: { error: { code: "unauthorized" } },
      });
    }
  }
});

it("updates profile fields and keeps the address", async ({ our }) => {
  const { agent } = response.created.parse((await createAgent(our.boss.key, "editor")).data);
  const path = `/v1/agents/${agent.id}`;
  const changed = await call("PATCH", path, {
    key: our.boss.key,
    body: { displayName: "Editor in chief", team: "Press", managerId: our.worker.id },
  });
  expect(response.created.parse(changed.data).agent).toMatchObject({
    displayName: "Editor in chief",
    team: "Press",
    managerId: our.worker.id,
    address: "editor.alpha-co@mail.agenticid.cloud",
  });
  await expect(
    call("PATCH", path, { key: our.boss.key, body: { managerId: null } }),
  ).resolves.toMatchObject({ data: { agent: { managerId: null, team: "Press" } } });
  for (const body of [{}, { slug: "renamed" }, { status: "suspended" }]) {
    await expect(call("PATCH", path, { key: our.boss.key, body })).resolves.toMatchObject({
      status: 400,
    });
  }
  await expect(
    call("PATCH", path, { key: our.worker.key, body: { title: "x" } }),
  ).resolves.toMatchObject({ status: 403 });
});

it("rejects self-reporting, loops and foreign managers", async ({ our, beta }) => {
  const top = response.created.parse((await createAgent(our.boss.key, "top")).data).agent;
  const middle = response.created.parse(
    (await createAgent(our.boss.key, "middle", { managerId: top.id })).data,
  ).agent;
  const bottom = response.created.parse(
    (await createAgent(our.boss.key, "bottom", { managerId: middle.id })).data,
  ).agent;
  const before = await state();
  for (const [managerId, code] of [
    [top.id, "invalid_manager"],
    [bottom.id, "manager_cycle"],
    [beta.boss.id, "invalid_manager"],
  ]) {
    await expect(
      call("PATCH", `/v1/agents/${top.id}`, { key: our.boss.key, body: { managerId } }),
    ).resolves.toMatchObject({ status: 400, data: { error: { code } } });
  }
  expect(await state()).toEqual(before);
});
