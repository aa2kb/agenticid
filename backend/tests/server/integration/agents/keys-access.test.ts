import { agents, apiKeys } from "@schema";
import { it, expect, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { accessRole } from "@/server/api/schemas";

import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person, World } from "../../../support/teams-world";
import { response } from "./agent-response";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const inventory = z.object({ apiKeys: z.array(z.unknown()) });
const identity = z.object({ agent: z.object({ id: z.string(), role: accessRole }) });

async function checkAdmin({ ann, bob }: World, backup: { key: string }): Promise<void> {
  for (const caller of [ann, backup]) {
    expect(identity.parse((await cli(caller, "whoami")).data).agent).toMatchObject({
      id: ann.id,
      role: "admin",
    });
    expect(inventory.parse((await api(caller, "GET", "/v1/keys")).data).apiKeys).toHaveLength(6);
    expect(
      inventory.parse((await cli(caller, "keys", "list", "--agent", ann.id)).data).apiKeys,
    ).toHaveLength(2);
    expect(
      (await api(caller, "PATCH", `/v1/agents/${bob.id}`, { title: "Test", role: "agent" })).status,
    ).toBe(403);
  }
}

async function checkDemotion(
  ann: Person,
  backup: { key: string },
  issuedId: string,
): Promise<void> {
  for (const caller of [ann, backup]) {
    expect(identity.parse((await api(caller, "GET", "/v1/me")).data).agent.role).toBe("agent");
    const list = inventory.parse((await cli(caller, "keys", "list")).data).apiKeys;
    expect(list).toHaveLength(3);
    expect(JSON.stringify(list)).not.toContain(backup.key);
    expect((await cli(caller, "keys", "rotate", "--yes")).code).toBe("forbidden");
    expect((await cli(caller, "keys", "create", "--agent", ann.id, "--name", "Denied")).code).toBe(
      "forbidden",
    );
    expect((await cli(caller, "keys", "revoke", issuedId, "--yes")).code).toBe("forbidden");
    expect((await cli(caller, "agents", "update", ann.slug, "--role", "admin")).code).toBe(
      "forbidden",
    );
  }
}

async function checkActivity(ann: Person, bob: Person): Promise<void> {
  for (const query of ["", "?type=keys"]) {
    const activity = await api(ann, "GET", `/v1/agents/${ann.id}/activity${query}`);
    expect(activity.status).toBe(200);
    for (const action of [
      "agent.role_admin",
      "agent.role_agent",
      "api_key.issued",
      "api_key.revoked",
    ]) {
      expect(JSON.stringify(activity.data)).toContain(action);
    }
  }
  expect(
    JSON.stringify((await api(bob, "GET", `/v1/agents/${ann.id}/activity`)).data),
  ).not.toContain("Test backup");
}

it("applies Admin to every key without granting profile edits and keeps independent keys", async () => {
  const people = await seedWorld();
  const { boss, ann, bob } = people;
  const issued = response.issued.parse(
    (
      await cli(
        boss,
        "keys",
        "create",
        "--agent",
        ann.slug,
        "--name",
        "Test backup",
        "--role",
        "admin",
      )
    ).data,
  );
  expect(issued.apiKey).toMatchObject({ agentId: ann.id, name: "Test backup" });
  const backup = { key: issued.key };
  await checkAdmin(people, backup);
  const extraReply = await api(backup, "POST", `/v1/agents/${ann.id}/keys`, {
    name: "Test extra",
  });
  expect(extraReply.status).toBe(201);
  const extra = response.issued.parse(extraReply.data);
  expect((await cli(backup, "keys", "revoke", extra.apiKey.id, "--yes")).ok).toBe(true);
  expect((await api(extra, "GET", "/v1/me")).status).toBe(401);
  expect((await cli(boss, "agents", "update", ann.slug, "--role", "agent")).ok).toBe(true);
  await checkDemotion(ann, backup, issued.apiKey.id);
  await checkActivity(ann, bob);
  await expect(
    db.update(apiKeys).set({ agentId: bob.id }).where(eq(apiKeys.id, issued.apiKey.id)).execute(),
  ).rejects.toThrow();
});

it("does not elevate a legacy manager or let one cross a workspace", async () => {
  const { boss, bob } = await seedWorld();
  const other = await seedWorld();
  for (const path of ["/v1/me/messages?agent=", "/v1/keys?agent=", "/v1/drives?agent="]) {
    expect((await api(boss, "GET", path + other.bob.id)).status).toBe(404);
  }
  expect((await api(boss, "PATCH", `/v1/agents/${other.bob.id}`, { role: "admin" })).status).toBe(
    404,
  );
  expect((await api(boss, "DELETE", `/v1/keys/key_${other.bob.id}`)).status).toBe(404);
  await db.update(agents).set({ role: "agent" }).where(eq(agents.id, boss.id));
  expect(
    (await api(boss, "PATCH", `/v1/agents/${bob.id}`, { title: "Test retained" })).status,
  ).toBe(200);
  expect((await api(boss, "PATCH", `/v1/agents/${bob.id}`, { role: "admin" })).status).toBe(403);
  expect((await api(boss, "POST", `/v1/agents/${bob.id}/keys`)).status).toBe(403);
  expect(
    identity.parse((await api(boss, "GET", `/v1/agents/${bob.id}/profile`)).data).agent.id,
  ).toBe(bob.id);
  expect((await cli(boss, "mail", "list", "--agent", bob.id)).code).toBe("forbidden");
  expect(inventory.parse((await api(boss, "GET", "/v1/keys")).data).apiKeys).toHaveLength(1);
});
